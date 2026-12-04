# Interactive fields on imported worksheets

With `AddXlsx(bytes, { interactiveForms: true })`, numeric constants on visible worksheet cells become editable text fields and formula cells become read-only text fields showing their cached results. Other cells remain static. Automatic eligibility follows the Java reference and avoids requiring callers to enumerate addresses. Keep static output as the default. Formula translation and recalculation belong to `bd9s.2`.

Use the existing worksheet layout for pagination, merged cells, scaling and margins. Each editable value is drawn by its widget, so editing it replaces the previous display. Give fields stable names derived from the source sheet index and cell address, disambiguating any existing form names. Widgets need saved normal appearances so their initial display works with scripting disabled.
