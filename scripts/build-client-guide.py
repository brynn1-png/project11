"""Build the nontechnical South Emerald client guide PDF."""

from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    HRFlowable, KeepTogether, PageBreak, Paragraph, SimpleDocTemplate,
    Spacer, Table, TableStyle,
)


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output" / "pdf" / "south-emerald-client-guide.pdf"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)

FONT_DIR = Path("C:/Windows/Fonts")
pdfmetrics.registerFont(TTFont("Arial", str(FONT_DIR / "arial.ttf")))
pdfmetrics.registerFont(TTFont("Arial-Bold", str(FONT_DIR / "arialbd.ttf")))
pdfmetrics.registerFontFamily("Arial", normal="Arial", bold="Arial-Bold")

GREEN = colors.HexColor("#16452e")
GREEN_2 = colors.HexColor("#147a43")
PALE = colors.HexColor("#edf5ef")
YELLOW = colors.HexColor("#f4e90b")
INK = colors.HexColor("#17211b")
MUTED = colors.HexColor("#52605a")
LINE = colors.HexColor("#d9e4dc")
WHITE = colors.white

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="CoverKicker", fontName="Arial-Bold", fontSize=10, leading=14, textColor=GREEN_2, spaceAfter=11))
styles.add(ParagraphStyle(name="CoverTitle", fontName="Arial-Bold", fontSize=27, leading=33, textColor=GREEN, spaceAfter=13))
styles.add(ParagraphStyle(name="CoverSubtitle", fontName="Arial", fontSize=13, leading=20, textColor=MUTED, spaceAfter=24))
styles.add(ParagraphStyle(name="Section", fontName="Arial-Bold", fontSize=16, leading=21, textColor=GREEN, spaceBefore=4, spaceAfter=11, keepWithNext=True))
styles.add(ParagraphStyle(name="Subsection", fontName="Arial-Bold", fontSize=11.5, leading=16, textColor=INK, spaceBefore=11, spaceAfter=5, keepWithNext=True))
styles.add(ParagraphStyle(name="BodyCustom", fontName="Arial", fontSize=9.2, leading=14.6, textColor=INK, spaceAfter=8))
styles.add(ParagraphStyle(name="SmallCustom", fontName="Arial", fontSize=8.2, leading=12.5, textColor=MUTED, spaceAfter=6))
styles.add(ParagraphStyle(name="LabelCustom", fontName="Arial-Bold", fontSize=8, leading=11, textColor=GREEN_2, spaceAfter=4))
styles.add(ParagraphStyle(name="CardTitle", fontName="Arial-Bold", fontSize=10, leading=14, textColor=GREEN, spaceAfter=5))
styles.add(ParagraphStyle(name="CardBody", fontName="Arial", fontSize=8.7, leading=13.3, textColor=INK, spaceAfter=5))
styles.add(ParagraphStyle(name="TableHead", fontName="Arial-Bold", fontSize=8, leading=11, textColor=WHITE))
styles.add(ParagraphStyle(name="TableCell", fontName="Arial", fontSize=8, leading=11.5, textColor=INK))
styles.add(ParagraphStyle(name="Quote", fontName="Arial-Bold", fontSize=10.5, leading=16, textColor=GREEN, spaceAfter=7))
styles.add(ParagraphStyle(name="CenterSmall", fontName="Arial", fontSize=8.5, leading=12, textColor=MUTED, alignment=TA_CENTER))


def p(text, style="BodyCustom"):
    return Paragraph(text, styles[style])


def esc(text):
    return escape(text)


def bullet(text):
    return p(f'<font color="#147a43"><b>•</b></font>  {text}')


def section(title, intro=None):
    items = [p(esc(title), "Section")]
    if intro:
        items.append(p(intro))
    return items


def card(title, purpose, actions, explain, note=None):
    items = [p(esc(title), "CardTitle"), p(f"<b>What it is:</b> {purpose}", "CardBody"),
             p(f"<b>What people do:</b> {actions}", "CardBody"),
             p(f"<b>How to explain it:</b> “{explain}”", "CardBody")]
    if note:
        items.append(p(f"<b>Remember:</b> {note}", "CardBody"))
    box = Table([[items]], colWidths=[168 * mm])
    box.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PALE),
        ("BOX", (0, 0), (-1, -1), 0.5, LINE),
        ("LINEBEFORE", (0, 0), (0, -1), 3, GREEN_2),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("RIGHTPADDING", (0, 0), (-1, -1), 12),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    return [KeepTogether([box, Spacer(1, 8)])]


def table(headers, rows, widths):
    data = [[p(esc(h), "TableHead") for h in headers]]
    data += [[p(cell, "TableCell") for cell in row] for row in rows]
    t = Table(data, colWidths=widths, repeatRows=1, hAlign="LEFT")
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), GREEN),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, colors.HexColor("#f6f9f6")]),
        ("LINEBELOW", (0, 0), (-1, 0), 1, GREEN_2),
        ("LINEBELOW", (0, 1), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    return t


def page_header_footer(canvas, doc):
    canvas.saveState()
    w, h = A4
    if doc.page > 1:
        canvas.setFillColor(GREEN)
        canvas.rect(0, h - 12 * mm, w, 12 * mm, fill=1, stroke=0)
        canvas.setFillColor(WHITE)
        canvas.setFont("Arial-Bold", 8)
        canvas.drawString(21 * mm, h - 8 * mm, "SOUTH EMERALD  |  CLIENT GUIDE")
    canvas.setStrokeColor(LINE)
    canvas.line(21 * mm, 17 * mm, w - 21 * mm, 17 * mm)
    canvas.setFont("Arial", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(21 * mm, 12 * mm, "South Emerald Supermarket Inventory  •  24 November 2026")
    canvas.drawRightString(w - 21 * mm, 12 * mm, str(doc.page))
    canvas.restoreState()


story = []

# Cover
story += [Spacer(1, 24 * mm), p("CLIENT GUIDE", "CoverKicker"),
          p("South Emerald<br/>Supermarket Inventory", "CoverTitle"),
          p("A plain-language guide to every page, the daily workflows, and how the system works behind the scenes.", "CoverSubtitle")]
story.append(HRFlowable(width="100%", thickness=3, color=YELLOW, spaceAfter=20))
story += [p("What this system helps the store do", "Section"),
          p("The system keeps one shared record of products, available stock, sales, returns, and daily cashier reports. Staff can identify products by barcode, record stock received, complete cash sales, and see when products are low, expired, or damaged."),
          p("It is designed for one grocery-store location. It supports inventory and sales records; it is not a complete accounting system or online payment processor."),
          p("Who this guide is for", "Subsection"),
          p("Owners, managers, inventory staff, cashiers, and anyone who needs to introduce the system to another person. Each page below includes a short sentence you can use when explaining it."),
          p("How to use this guide", "Subsection"),
          bullet("Read the page descriptions when introducing a staff member to their work area."),
          bullet("Use the daily workflow examples to explain how one action affects the next."),
          bullet("Use the final sections to understand the codebase without reading programming code."),
          Spacer(1, 6 * mm),
          p("Important operating point", "LabelCustom"),
          p("A completed sale or stock receipt needs a live connection to the shared database. The app may display a recently saved product list during a temporary outage, but it will not confirm a sale from that saved list.")]
story.append(PageBreak())

# System map and roles
story += section("1. The system at a glance", "Think of the system as a shared store record. Staff use the screens; the system checks permissions; the database saves the final result.")
flow = table(["Staff action", "System result", "Where to check it"], [
    ("Receive a delivery", "Adds a quantity to a specific product batch.", "Products, Stock Levels, Activity"),
    ("Confirm a cash sale", "Creates a receipt and reduces available stock.", "Activity & Receipts, Reports, My Daily Sales"),
    ("Report damaged stock", "Sets aside the affected quantity immediately.", "Product Issues, Stock Levels, Activity"),
    ("Request a return", "Creates a review request; stock changes only if approved as resellable.", "Returns, Daily Verification, Activity"),
    ("Remit daily sales", "Marks that cashier's sales as submitted and stops more sales for that day.", "My Daily Sales, Daily Verification"),
], [38 * mm, 71 * mm, 59 * mm])
story += [flow, Spacer(1, 9 * mm)]
story += section("2. Who can do what", "The menu changes with the signed-in role. People see the pages and actions that apply to their work; important checks also run when data is saved.")
story += [table(["Role", "Main responsibilities"], [
    ("Administrator", "Manages products and staff, receives stock, handles sales and returns, verifies the day, sees all relevant records, and may reopen a cashier's remittance while the day is open."),
    ("Manager", "Manages products, receives stock, reviews product issues and returns, and submits or verifies daily sales."),
    ("Inventory staff", "Receives stock, checks inventory and reports, records sales and return requests, and reports product issues."),
    ("Cashier", "Records sales and return requests, checks their own sales and reports, reports product issues, and remits their own daily sales."),
], [35 * mm, 133 * mm]), Spacer(1, 5 * mm),
          p("Special private page", "Subsection"),
          p("Diagnostics is available only to the active administrator signed in as <b>admin@gmail.com</b>. Other administrators do not receive access to that page.")]
story.append(PageBreak())

# Pages 1
story += section("3. Pages for starting and selling", "Most navigation items are views inside the signed-in application. Login and Diagnostics have their own web addresses.")
story += card("Login", "The secure entry point for staff.", "Enter the assigned email and password to sign in. Use Sign out when finished, especially on a shared device.", "Login identifies the staff member and decides which work areas they may use.")
story += card("Dashboard", "A quick picture of stock and recent activity.", "Review low-stock or out-of-stock alerts, recent activity, and shortcuts to sales or receiving.", "This is the store's starting screen. It points people to items that need attention.", "The summary can differ by role.")
story += card("Products", "The catalog of items sold by the store.", "Find a product, check its barcode and details, print a label, or open its stock receipt. Administrators and managers can create or edit items, manage categories, and archive them.", "Products answers: What is this item, how is it identified, and is it still active?", "Only administrators can permanently delete an eligible archived product; that action removes related history.")
story += card("Sales", "The checkout workspace for cash purchases.", "Scan with a barcode reader or camera, or search manually; adjust the cart, enter cash received, confirm, then review or print the receipt. Price Check shows a price without adding an item to the cart.", "A sale becomes official when the whole receipt is confirmed; stock then decreases.", "A cashier who already remitted their sales cannot record another sale that day unless an administrator reopens the remittance.")
story.append(PageBreak())

# Pages 2
story += section("4. Pages for returns and stock")
story += card("Returns", "A request to return products from a completed sale.", "Find the original receipt, select items and quantities, mark their condition, and provide a reason. A manager or administrator reviews the request later.", "A return request does not immediately put goods back on the shelf.", "Only approved resellable units return to available stock; damaged or expired units do not.")
story += card("Receive Stock", "The record of goods entering the store.", "Select or scan a product, enter quantity and purchase cost, add batch and expiry details where needed, then submit.", "Receiving increases stock and preserves details about the delivery batch.", "Scanning selects a product; it does not save the delivery by itself.")
story += card("Product Issues", "A record of damaged or questionable items.", "Select a product, enter the affected quantity, choose Damaged, Other issue, or a custom label, and describe the concern. Managers or administrators later confirm the loss or release eligible units.", "Reporting an issue immediately removes the affected units from sellable stock while the report is reviewed.")
story += card("Stock Levels", "A read-only stock overview.", "Filter items by all, in stock, low stock, or out of stock to decide what needs replenishment.", "Stock Levels answers: How many units are available, and which products need attention?", "A stock alert can take staff straight to this view or to Receive Stock, depending on their role.")
story.append(PageBreak())

# Pages 3
story += section("5. Pages for records, reports, and administration")
story += card("Activity & Receipts", "The history of stock changes, sales receipts, and customer returns.", "Search or switch among the three types of records. Open a receipt to see its items, payment, related returns, and review timeline; print or save it as a PDF when needed.", "This page explains what happened to stock and which receipt or return it belongs to.", "Cashiers see only their own sales history; higher roles have broader access.")
story += card("My Daily Sales / Daily Verification", "The end-of-day review area; the name and controls depend on role.", "A cashier reviews only their own completed sales and selects Remit my sales at shift end. Managers and administrators review all cashier remittances, pending returns, and the store day; they submit and verify the day.", "Each cashier submits their own daily sales. Management checks the whole day after everyone has submitted.", "Only an administrator can reopen a cashier's remittance while the store day remains open.")
story += card("Reports", "Summaries that help review sales and inventory.", "Choose Daily Sales, Current Inventory, Stock Movement, Low Stock, or Expiring Products; filter, print or save as PDF, or download CSV where offered.", "Reports turn recorded activity into summaries for decisions and follow-up.", "Cashiers see their own sales; broader inventory and sales reports depend on role.")
story += card("Staff Accounts", "Employee sign-ins, roles, and active status.", "Administrators add an account, choose a role, change another employee's role, or deactivate/reactivate an account.", "This page controls who can sign in and what work they can do.", "Adding an account requires the server's staff-management configuration; an administrator cannot change their own account here.")
story.append(PageBreak())

# Diagnostics + workflows
story += section("6. Private diagnostics and help")
story += card("Diagnostics", "A private record of captured server failures.", "The designated administrator searches by operation and opens a record to see when it failed, the recorded reason, and a reference number.", "This helps the technical team investigate a failure without showing internal details to staff.", "Only the active administrator at admin@gmail.com may open it. It does not show old failures from before deployment or every browser-only problem.")
story += [p("Other useful controls", "Subsection"),
          bullet("The stock alert bell highlights products that need attention."),
          bullet("The profile menu shows the signed-in account, a short in-app help guide, and a theme switch."),
          bullet("On a phone or narrow screen, the main menu opens as a drawer."),
          Spacer(1, 7 * mm)]
story += section("7. Four common store stories")
story += [p("A customer buys groceries", "Subsection"),
          p("Sales → scan or find items → enter cash received → confirm → give the receipt. The confirmed sale decreases stock and appears in Activity & Receipts, Reports, and the cashier's daily sales."),
          p("A new delivery arrives", "Subsection"),
          p("Products → find or register the item if needed → Receive Stock → enter quantity and batch details → submit. The new quantity appears in Stock Levels and the receiving record appears in Activity."),
          p("A damaged item is found", "Subsection"),
          p("Product Issues → select item and affected quantity → describe the issue → submit. Those units are set aside immediately; management later confirms the loss or returns eligible units to stock."),
          p("A customer returns an item", "Subsection"),
          p("Returns → find the sale → state quantity, condition, and reason → submit. Management reviews it in Daily Verification. Only approved resellable units increase stock.")]
story.append(PageBreak())

# End of day and mechanics
story += section("8. Closing the sales day")
story += [table(["Step", "Who", "What happens"], [
    ("1. Review own sales", "Each cashier", "Checks their own receipts and system-calculated total after the shift."),
    ("2. Remit sales", "Each cashier", "Submits their daily record. The system stops more sales for that cashier on that day."),
    ("3. Review the store day", "Manager or administrator", "Checks that all cashiers with sales have remitted and reviews their totals."),
    ("4. Submit and verify", "Manager or administrator", "Submits the whole day for review, resolves pending returns, then marks it verified."),
], [35 * mm, 41 * mm, 92 * mm]), Spacer(1, 5 * mm),
          p("If a sale was missed after remittance, only an administrator may reopen that cashier's remittance while the store day is still open. The cashier can then record the missed sale and remit again."),
          p("Cash counting and any difference between physical cash and system sales are outside this workflow.", "SmallCustom")]
story += section("9. How the codebase works, in ordinary language")
story += [p("The screens", "Subsection"),
          p("The website presents forms, lists, receipts, and reports. It guides staff through tasks and shows messages when something needs correction. The page itself is not the final store record."),
          p("The rules", "Subsection"),
          p("When someone submits a sale, delivery, return, or issue, the server checks who they are and whether the information is valid. Important stock changes are completed together, so a failed action should not leave half a sale or half a stock update."),
          p("The shared record", "Subsection"),
          p("The database keeps products, batches, quantities, receipts, returns, daily sales, and action history. It is the source of truth for final numbers. A temporary saved product list may help staff search during a connection problem, but it cannot finalize a sale."),
          p("The safeguards", "Subsection"),
          p("Roles limit what staff can see and do. Sales use available, non-expired stock. The system records important changes so managers can trace what happened. Errors shown in Diagnostics are restricted to the designated administrator.")]
story.append(PageBreak())

# Glossary and limitations
story += section("10. Words used in the system")
story += [table(["Term", "Plain meaning"], [
    ("Product", "An item the store identifies and may sell."),
    ("Barcode", "The number or pattern used to find a product quickly."),
    ("Batch", "A specific group of units received together, often with its own expiry date and cost."),
    ("On-hand stock", "Units recorded in inventory, including units that may not be sellable."),
    ("Sellable stock", "Units the system currently allows to be sold."),
    ("Receipt", "The permanent record of one confirmed customer sale."),
    ("Remittance", "A cashier's submission of their completed daily sales for management review."),
    ("Verification", "Management's review and final confirmation of the store day's record."),
    ("Archive", "Remove a product from active use while keeping it available for permitted review or restoration."),
    ("CSV", "A spreadsheet-friendly download of report rows."),
], [39 * mm, 129 * mm]), Spacer(1, 8 * mm)]
story += section("11. Boundaries and practical reminders")
story += [bullet("The system covers one store location; it does not manage multiple branches."),
          bullet("It is not a full accounting, supplier-management, delivery-tracking, or online-payment system."),
          bullet("Camera scanning needs browser permission and a secure site. Manual entry remains available."),
          bullet("Sales, receiving, and other final changes need the live shared database."),
          bullet("Product Issues and Diagnostics require their latest database updates before hosted use; the technical team should confirm those updates are active."),
          bullet("Some hardware and hosted-environment acceptance checks remain open. Confirm them before relying on a newly deployed feature in daily operations."),
          Spacer(1, 6 * mm),
          p("A simple way to introduce the system", "Subsection"),
          p("“South Emerald gives our staff one shared place to identify products, record deliveries and sales, monitor stock, handle returns and damaged items, and review each cashier's day. Each person sees the work that belongs to their role.”", "Quote")]

doc = SimpleDocTemplate(
    str(OUTPUT), pagesize=A4, rightMargin=21 * mm, leftMargin=21 * mm,
    topMargin=23 * mm, bottomMargin=23 * mm, title="South Emerald Supermarket Inventory - Client Guide",
    author="South Emerald Supermarket", subject="Plain-language system and page guide",
)
doc.build(story, onFirstPage=page_header_footer, onLaterPages=page_header_footer)
print(OUTPUT)
