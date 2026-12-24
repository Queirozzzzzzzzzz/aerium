// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { canExtract, extractText } from ".";

const zip = (files: Record<string, string>) =>
  zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));

const rels = (...targets: string[]) =>
  `<Relationships>${targets.map((t, i) => `<Relationship Id="r${i + 1}" Target="${t}"/>`).join("")}</Relationships>`;

describe("extractText", () => {
  it("reads Word paragraphs and tables", async () => {
    const body =
      `<w:p><w:pPr><w:tabs><w:tab/></w:tabs></w:pPr><w:r><w:t>Title</w:t></w:r></w:p>` +
      `<w:tbl><w:tr><w:tc><w:p><w:r><w:t>a</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>b</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`;
    const file = zip({ "word/document.xml": `<w:document xmlns:w="w"><w:body>${body}</w:body></w:document>` });
    expect(await extractText(file, "docx")).toBe("Title\na\tb\n");
  });

  it("reads slides in presentation order", async () => {
    const slide = (text: string) => `<p:sld xmlns:p="p" xmlns:a="a"><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:sld>`;
    const file = zip({
      "ppt/presentation.xml": `<p:presentation xmlns:p="p" xmlns:r="r"><p:sldId id="256" r:id="r2"/><p:sldId id="257" r:id="r1"/></p:presentation>`,
      "ppt/_rels/presentation.xml.rels": rels("slides/slide1.xml", "slides/slide2.xml"),
      "ppt/slides/slide1.xml": slide("second"),
      "ppt/slides/slide2.xml": slide("first"),
    });
    expect(await extractText(file, "pptx")).toBe("first\n\nsecond\n");
  });

  it("reads spreadsheet cells by column, with dates", async () => {
    const file = zip({
      "xl/workbook.xml": `<workbook xmlns:r="r"><sheet name="Costs" r:id="r1"/></workbook>`,
      "xl/_rels/workbook.xml.rels": rels("worksheets/sheet1.xml"),
      "xl/sharedStrings.xml": `<sst><si><t>Rent</t></si></sst>`,
      "xl/styles.xml": `<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>`,
      "xl/worksheets/sheet1.xml": `<worksheet><row><c r="A1" t="s"><v>0</v></c><c r="C1" s="1"><v>46082</v></c></row></worksheet>`,
    });
    expect(await extractText(file, "xlsx")).toBe("Costs\nRent\t\t2026-03-01\n");
  });

  it("reads OpenDocument text and sheets", async () => {
    const content = (body: string) =>
      zip({ "content.xml": `<office:document-content xmlns:office="o" xmlns:text="t" xmlns:table="b"><office:body>${body}</office:body></office:document-content>` });
    expect(await extractText(content(`<text:h>Head</text:h><text:p>a<text:s text:c="2"/>b</text:p>`), "odt")).toBe("Head\na  b\n");
    const sheet = `<table:table table:name="S"><table:table-row><table:table-cell table:number-columns-repeated="2"/><table:table-cell><text:p>x</text:p></table:table-cell><table:table-cell table:number-columns-repeated="16000"/></table:table-row><table:table-row table:number-rows-repeated="1000000"><table:table-cell/></table:table-row></table:table>`;
    expect(await extractText(content(sheet), "ods")).toBe("S\n\t\tx\n");
  });

  it("reads e-book chapters in order", async () => {
    const file = zip({
      "META-INF/container.xml": `<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>`,
      "OPS/book.opf": `<package><manifest><item id="c" href="text/one%20a.xhtml"/></manifest><spine><itemref idref="c"/></spine></package>`,
      "OPS/text/one a.xhtml": `<html><head><title>no</title></head><body><h1>One</h1><p>Body</p></body></html>`,
    });
    expect(await extractText(file, "epub")).toBe("One\n\nBody\n");
  });

  it("reads RTF, skipping font tables and decoding escapes", async () => {
    const rtf = String.raw`{\rtf1\ansi\ansicpg1252{\fonttbl{\f0 Arial;}}{\*\generator x;}caf\'e9\par \u8364? \{ok\}}`;
    expect(await extractText(strToU8(rtf), "rtf")).toBe("café\n€ {ok}\n");
  });

  it("reads HTML without scripts", async () => {
    const html = `<body>\n  <p>Hi <b>there</b></p>\n  <script>bad()</script>\n</body>`;
    expect(await extractText(strToU8(html), "html")).toBe("Hi there\n");
  });

  it("explains unsupported, damaged and empty files", async () => {
    expect(canExtract("doc")).toBe(false);
    expect(canExtract("constructor")).toBe(false);
    await expect(extractText(strToU8("junk"), "docx")).rejects.toThrow("damaged");
    await expect(extractText(zip({ "content.xml": "<a><body/></a>" }), "odt")).rejects.toThrow("No text found");
  });
});
