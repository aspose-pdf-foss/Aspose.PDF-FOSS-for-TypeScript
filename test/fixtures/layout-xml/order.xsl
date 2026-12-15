<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="xml" encoding="utf-8" omit-xml-declaration="yes"/>
  <xsl:template match="/order">
    <Document xmlns="Aspose.Pdf">
      <Page>
        <PageInfo Width="350" Height="410"/>
        <TextFragment Text="Order {@number}"/>
        <xsl:for-each select="item">
          <TextFragment><TextSegment><xsl:value-of select="."/></TextSegment></TextFragment>
        </xsl:for-each>
      </Page>
    </Document>
  </xsl:template>
</xsl:stylesheet>
