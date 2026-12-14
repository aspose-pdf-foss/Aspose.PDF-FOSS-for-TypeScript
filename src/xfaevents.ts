/** Conversion-only XFA event state. Each layout operation builds a candidate
 * template, so an invalid target or an exhausted budget leaves the last
 * complete instance tree available to the converter. */
import { rethrowLimit, UnsupportedFeatureError } from './errors.js';
import { parseXfaTemplate, type XfaEventInstances, type XfaField, type XfaTemplate } from './xfatemplate.js';
import { bindFieldValue, type XfaDataGroups, type XfaGlobals, type XfaValues } from './xfadata.js';
import { EventBudget, EventLimitError, evaluateEventExpression, parseEventScript, type EventPhase } from './xfaexpression.js';
import type { XmlNode } from './xml.js';

type Scalar = string | number | boolean;
type Presence = 'visible' | 'hidden';
type Inventory = 'fields' | 'owners' | 'families';
type Handlers = Record<EventPhase, XmlNode[]> & { numeric: boolean };

function refuse(reason: string): never { throw new UnsupportedFeatureError(reason); }
class CalculationCycle extends UnsupportedFeatureError {}
function parentOf(name: string): string {
  const end = name.lastIndexOf('].');
  return end < 0 ? '' : name.slice(0, end + 1);
}
function join(scope: string, name: string): string { return scope ? scope + '.' + name : name; }

function handlers(node: XmlNode): Handlers {
  const events: Handlers = { initialize: [], calculate: [], ready: [], numeric: false };
  for (const child of node.children) {
    if (child.name === 'value') events.numeric = ['integer', 'decimal', 'float'].includes(child.children[0]?.name);
    if (child.name === 'calculate') events.calculate.push(child);
    if (child.name !== 'event') continue;
    const activity = child.attrs.get('activity');
    const ref = child.attrs.get('ref');
    if (activity === 'initialize' || (activity === 'ready' && (!ref || ref === '$form')))
      events[activity].push(child);
  }
  return events;
}

function operation(handler: XmlNode, phase: EventPhase, budget: EventBudget) {
  budget.spend(handler.children.length);
  const scripts = handler.children.filter(c => c.name === 'script');
  if (scripts.length !== 1 || scripts[0].children.length ||
      handler.children.some(c => c.name !== 'script' && c.name !== 'extras' && !(phase === 'calculate' && c.name === 'message')))
    refuse('Expected a single XFA event script');
  const script = scripts[0], runAt = script.attrs.get('runAt');
  if (runAt !== undefined && runAt !== 'client' && runAt !== 'both')
    refuse('Unsupported XFA script runAt="' + runAt + '"');
  return parseEventScript(script.text, script.attrs.get('contentType'), phase, budget);
}

function makeState(root: XmlNode, groups: XfaDataGroups, counts: ReadonlyMap<string, number>,
  presence: ReadonlyMap<string, Presence>, spend?: (n?: number) => void, spendLayout?: (n: number) => void) {
  const instances: XfaEventInstances = { owners: new Map(), families: new Map(), counts, presence, spend };
  const template = parseXfaTemplate(root, groups, instances, spendLayout);
  const fields = new Map(template.fields.map(f => [f.name, f]));
  return { ...instances, template, fields, occurrences: undefined as Map<string, string[]> | undefined };
}
type State = ReturnType<typeof makeState>;

/** Discover all occurrences even where a named draw consumed an intervening
 * index. Build the wildcard index only if a script actually requests it. */
function occurrences(state: State, key: string, budget: EventBudget): string[] {
  if (!state.occurrences) {
    budget.spend(state.owners.size);
    const index = new Map<string, string[]>();
    for (const name of state.owners.keys()) {
      const family = name.slice(0, name.lastIndexOf('['));
      const group = index.get(family);
      if (group) group.push(name);
      else index.set(family, [name]);
    }
    state.occurrences = index;
  }
  return state.occurrences.get(key) ?? [];
}

/** Resolve a path in the owner's container, then each enclosing scope. The
 * explicit `this` prefix anchors lookup to the owner. */
function resolve(state: State, owner: string, path: string, inventory: Inventory, budget: EventBudget): string[] {
  const parts = path.split('.');
  const anchored = parts[0] === 'this';
  if (anchored) parts.shift();
  function instanceFamily(key: string): string | undefined {
    const bracket = key.lastIndexOf('[');
    const family = key.slice(0, bracket), range = state.families.get(family);
    const index = Number(key.slice(bracket + 1, -1));
    if (range && state.owners.get(key)?.name === 'subform' && index >= range.first && index < range.first + range.count)
      return family;
  }
  if (anchored && !parts.length && inventory === 'families')
    return [instanceFamily(owner) ?? refuse('No instance manager on ' + owner)];
  let scope = anchored || state.owners.get(owner)?.name === 'subform' ? owner : parentOf(owner);
  for (;;) {
    let matches = [scope], emptyFamily = false;
    for (const [i, part] of parts.entries()) {
      const next: string[] = [];
      for (const base of matches) {
        budget.spend();
        const key = join(base, part.replace(/\[\*\]$/, ''));
        if (part.endsWith('[*]')) {
          const found = occurrences(state, key, budget);
          budget.spend(found.length);
          for (const name of found) next.push(name);
          if (state.families.get(key)?.count === 0) emptyFamily = true;
        } else if (inventory === 'families' && i === parts.length - 1) {
          // A subform's explicit occurrence addresses the same instance manager.
          const family = part.endsWith(']') ? instanceFamily(key) : key;
          if (family !== undefined) next.push(family);
        } else next.push(part.endsWith(']') ? key : key + '[0]');
      }
      matches = next;
    }
    budget.spend(matches.length);
    const found = matches.filter(name => state[inventory].has(name));
    if (found.length || emptyFamily) return found;
    if (anchored || !scope) break;
    scope = parentOf(scope);
  }
  return refuse('Unresolved XFA reference ' + path);
}

function removedRow(name: string, family: string, firstRemoved: number, end: number): boolean {
  if (!name.startsWith(family + '[')) return false;
  const close = name.indexOf(']', family.length + 1);
  const index = Number(name.slice(family.length + 1, close));
  return close > family.length && (close === name.length - 1 || name[close + 1] === '.')
    && index >= firstRemoved && index < end;
}

/** Match the scalar values the converter can actually install on a terminal
 * field. An empty choice means no selection, including on an empty list. */
function validateValue(field: XfaField, value: string, budget: EventBudget): void {
  switch (field.ui) {
    case 'text': case 'numeric': case 'dateTime': case 'password': case 'barcode': return;
    case 'choiceList':
      if (value === '' || field.open === 'userControl') return;
      budget.spend(field.items?.length ?? 0);
      if (field.items?.some(item => item.export === value)) return;
      return refuse('Calculated value is not one of the choice exports for ' + field.name);
    case 'checkButton':
      if (!field.group && (value === '' || value === field.onState || value === (field.items?.[1]?.export ?? '0'))) return;
      break;
  }
  refuse('Cannot set a calculated scalar value on ' + field.name + ' (' + field.ui + ')');
}

export function evaluateXfaEvents(
  root: XmlNode, groups: XfaDataGroups, values: XfaValues, globals: XfaGlobals,
  saved: ReadonlyMap<string, string>, hybrid: ReadonlyMap<string, string | string[] | boolean | undefined>,
  options: { maxEventOperations?: number; maxEventDepth?: number },
  diagnose: (name: string, phase: EventPhase, reason: string) => void,
  validateHybrid?: (field: XfaField, value: string, budget: EventBudget) => void,
  spendLayout?: (n: number) => void,
): { template: XfaTemplate; computed: Map<string, string> } {
  const budget = new EventBudget(options.maxEventOperations, options.maxEventDepth);
  const spend = (n?: number) => budget.spend(n);
  // The initial template is also the ordinary converter's fallback when the
  // caller allows zero event operations. Only rebuilds spend event operations.
  let state = makeState(root, groups, new Map(), new Map(), undefined, spendLayout);
  const computed = new Map<string, Scalar>();
  const declarations = new WeakMap<XmlNode, Handlers>();
  function events(node: XmlNode): Handlers {
    let h = declarations.get(node);
    if (!h) { h = handlers(node); declarations.set(node, h); }
    return h;
  }
  let stopped = false;
  const reported = new Set<string>();
  function failure(name: string, phase: EventPhase, e: unknown): void {
    if (!(e instanceof UnsupportedFeatureError)) throw e;
    const key = JSON.stringify([name, phase, e.message]);
    if (!reported.has(key)) { diagnose(name, phase, e.message); reported.add(key); }
    if (e instanceof EventLimitError && e.limit === 'work') stopped = true;
  }

  function imported(name: string) {
    const field = state.fields.get(name)!;
    return bindFieldValue(field, values, globals) ?? hybrid.get(name);
  }
  function scalar(name: string, value: Scalar | string[]): Scalar {
    if (Array.isArray(value)) refuse('Expected a scalar value for ' + name);
    const node = state.owners.get(name);
    if (typeof value === 'string' && (state.fields.get(name)?.ui === 'numeric' || (node && events(node).numeric))) {
      spend(value.length);
      const number = Number(value);
      if (value.trim() !== '' && Number.isFinite(number)) return number;
    }
    return value;
  }
  function read(name: string): Scalar {
    return scalar(name, imported(name) ?? computed.get(name) ?? saved.get(name) ?? '');
  }
  function lookup(owner: string, path: string, value: (name: string) => Scalar): Scalar[] {
    return resolve(state, owner, path, 'fields', budget).map(value);
  }

  function calculate(): void {
    const visiting = new Set<string>(), completed = new Set<string>(), failed = new Map<string, unknown>();
    function visit(name: string): Scalar {
      if (failed.has(name)) throw failed.get(name);
      if (completed.has(name)) return read(name);
      const node = state.owners.get(name);
      const actions = node && events(node).calculate;
      if (!actions?.length || imported(name) !== undefined) return read(name);
      budget.spend();
      budget.depth(visiting.size + 1);
      if (visiting.has(name)) throw new CalculationCycle('XFA calculate dependency cycle at ' + name);
      visiting.add(name);
      try {
        if (actions.length !== 1) refuse('Expected one calculate event for ' + name);
        const op = operation(actions[0], 'calculate', budget);
        const value = evaluateEventExpression(op.expression, path => lookup(name, path, dependency), budget);
        const field = state.fields.get(name)!;
        const display = String(value);
        validateValue(field, display, budget);
        validateHybrid?.(field, display, budget);
        const raw = scalar(name, value);
        computed.set(name, value);
        completed.add(name);
        return raw;
      } catch (e) {
        rethrowLimit(e);
        // A shorter path to this dependency may still fit the depth budget.
        if (!(e instanceof EventLimitError)) {
          failed.set(name, e);
          computed.delete(name);
          failure(name, 'calculate', e);
        }
        throw e;
      } finally { visiting.delete(name); }
    }
    function dependency(name: string): Scalar {
      try { return visit(name); }
      catch (e) {
        rethrowLimit(e);
        if (!(e instanceof UnsupportedFeatureError) || e instanceof CalculationCycle || e instanceof EventLimitError) throw e;
        // A rejected calculation retains its imported/saved display. Other
        // fields can still read that scalar. A cycle must unwind in full.
        return read(name);
      }
    }
    for (const [name, node] of state.owners) {
      if (stopped) break;
      if (!events(node).calculate.length) continue;
      try {
        if (!state.fields.has(name)) refuse('A calculate event requires a body field');
        if (imported(name) === undefined) visit(name);
      } catch (e) {
        rethrowLimit(e);
        failure(name, 'calculate', e);
      }
    }
  }

  function layout(phase: 'initialize' | 'ready'): boolean {
    // Keep this phase's original owner identities even if a script grows or
    // replaces the instance tree. A removed row stops owning pending events.
    const snapshot = state.owners;
    const retired = new Set<string>();
    let countsChanged = false;
    for (const [name, node] of snapshot) {
      if (stopped) break;
      if (retired.has(name) || state.owners.get(name) !== node) continue;
      for (const handler of events(node)[phase]) {
        if (stopped || retired.has(name)) break;
        try {
          const op = operation(handler, phase, budget);
          const value = evaluateEventExpression(op.expression, path => lookup(name, path, read), budget);
          if (op.kind === 'presence') {
            const [target] = resolve(state, name, op.target, 'owners', budget);
            const el = state.owners.get(target)!;
            if (!el.attrs.get('name')) refuse('Presence requires a named body field or subform');
            if (value !== 'visible' && value !== 'hidden') refuse('Expected visible or hidden presence');
            if (value === (state.presence.get(target) ?? el.attrs.get('presence') ?? 'visible')) continue;
            spend(state.presence.size);
            const presence = new Map(state.presence).set(target, value);
            state = makeState(root, groups, state.counts, presence, spend);
          } else if (op.kind === 'count') {
            const [target] = resolve(state, name, op.target, 'families', budget);
            const family = state.families.get(target)!;
            if (typeof value === 'string') spend(value.length);
            const count = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
            if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < family.min ||
                count < 0 || (family.max !== -1 && count > family.max))
              refuse('Invalid XFA instance count for ' + target + ': ' + value);
            if (count === family.count) continue;
            const shrinks = count < family.count;
            const removed = (key: string) => shrinks && removedRow(key, target, family.first + count, family.first + family.count);
            if (shrinks) {
              for (const key of hybrid.keys()) {
                spend();
                if (removed(key)) refuse('Shrinking ' + target + ' would discard hybrid field ' + key);
              }
            }
            spend(state.counts.size + state.presence.size);
            const counts = new Map(state.counts).set(target, count);
            const presence = new Map(state.presence);
            if (shrinks) {
              for (const key of counts.keys()) if (removed(key)) counts.delete(key);
              for (const key of presence.keys()) if (removed(key)) presence.delete(key);
            }
            const next = makeState(root, groups, counts, presence, spend);
            // Same-name siblings after a repeat can change SOM indices.
            // Presence, saved data and remaining events all use those names.
            spend(state.owners.size);
            for (const [key, owner] of state.owners) {
              if (!removed(key) && owner !== next.owners.get(key))
                refuse('Changing ' + target + ' would displace ' + (hybrid.has(key) ? 'hybrid field ' : '') + key);
            }
            if (shrinks) {
              spend(snapshot.size + computed.size);
              for (const key of snapshot.keys()) if (removed(key)) retired.add(key);
              for (const key of computed.keys()) if (removed(key)) computed.delete(key);
            }
            state = next;
            countsChanged = true;
          }
        } catch (e) {
          rethrowLimit(e);
          failure(name, phase, e);
        }
      }
    }
    return countsChanged;
  }

  layout('initialize');
  if (!stopped) calculate();
  if (!stopped && layout('ready') && !stopped) calculate();
  const displayValues = new Map<string, string>();
  for (const [name, value] of computed) displayValues.set(name, String(value));
  return { template: state.template, computed: displayValues };
}
