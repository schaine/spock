"""Makes the derived Census answers in other/ from the two real files.

Run from this folder: python3 make_variants.py <path to privtime.xlsx of the same day>
See README.md for what each file stands for. Edits the sheet's XML as text,
so everything the edit does not touch stays exactly as the Census Bureau
wrote it.
"""
import re
import sys
import zipfile

SHEET = "xl/worksheets/sheet1.xml"
STRINGS = "xl/sharedStrings.xml"
ROW = re.compile(r'<row r="(\d+)"[^>]*?(?:/>|>.*?</row>)', re.S)
CELL = re.compile(r'<c r="([A-Z]+)(\d+)"[^>]*?(?:/>|>.*?</c>)', re.S)


def rewrite(source, target, sheet=lambda s: s, strings=lambda s: s):
    with zipfile.ZipFile(source) as zin, zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename == SHEET:
                data = sheet(data.decode()).encode()
            elif item.filename == STRINGS:
                data = strings(data.decode()).encode()
            zout.writestr(item, data)


def keep_rows(last_row, last_column="L"):
    """Keeps rows 1 to last_row and columns A to last_column: a smaller file with the same layout."""
    def edit(xml):
        xml = ROW.sub(lambda m: m.group(0) if int(m.group(1)) <= last_row else "", xml)
        return CELL.sub(lambda m: m.group(0) if len(m.group(1)) == 1 and m.group(1) <= last_column else "", xml)
    return edit


def without_row(number):
    """Leaves out one row and moves the rows below it up, as if it had never been written."""
    def renumber(m):
        row = int(m.group(1))
        return m.group(0) if row < number else m.group(0).replace(f'r="{row}"', f'r="{row - 1}"', 1)

    def edit(xml):
        xml = ROW.sub(lambda m: "" if int(m.group(1)) == number else m.group(0), xml)
        xml = ROW.sub(renumber, xml)
        return re.sub(r'<c r="([A-Z]+)(\d+)"',
                      lambda m: m.group(0) if int(m.group(2)) < number else f'<c r="{m.group(1)}{int(m.group(2)) - 1}"',
                      xml)
    return edit


def then(*edits):
    def edit(xml):
        for e in edits:
            xml = e(xml)
        return xml
    return edit


REAL = "privsatime_2026-12-01.xlsx"

# The file as the Census Bureau gave it before October 2026's figures (row 5).
rewrite(REAL, "other/privsatime_without_october_2026.xlsx", sheet=without_row(5))
# The title and column names only, no month: the answer for a test about another Series.
rewrite(REAL, "other/privsatime_no_months.xlsx", sheet=keep_rows(4))
# The same day's file of values not seasonally adjusted, under the expected name.
rewrite(sys.argv[1], "other/privtime_2026-12-01.xlsx", sheet=keep_rows(10))
# "Data center" renamed "Data centers".
rewrite(REAL, "other/privsatime_column_renamed.xlsx", sheet=keep_rows(10),
        strings=lambda s: s.replace("<t>Data center</t>", "<t>Data centers</t>", 1))
# October 2026 written "October 2026p" instead of "Oct-26p" (its "p", for preliminary, is a superscript run).
rewrite(REAL, "other/privsatime_month_written_differently.xlsx", sheet=keep_rows(10),
        strings=lambda s: s.replace("<t>Oct-26</t></r>", "<t>October 2026</t></r>", 1))
# September 2026's data-centre figure replaced by "(S)", the Census Bureau's mark for a figure it withholds.
rewrite(REAL, "other/privsatime_value_withheld.xlsx",
        sheet=then(keep_rows(10), lambda x: re.sub(r'<c r="J6" s="4"><v>\d+</v></c>',
                                                    '<c r="J6" s="4" t="inlineStr"><is><t>(S)</t></is></c>', x)))
# August 2026's row (7) emptied, as if a blank row cut the months in two.
rewrite(REAL, "other/privsatime_blank_row_among_months.xlsx",
        sheet=then(keep_rows(10), lambda x: ROW.sub(lambda m: "" if m.group(1) == "7" else m.group(0), x)))
# September 2026's data-centre cell (J6) left empty, between October's and August's figures.
rewrite(REAL, "other/privsatime_figure_missing.xlsx",
        sheet=then(keep_rows(10), lambda x: re.sub(r'<c r="J6" s="4"><v>\d+</v></c>', "", x)))
