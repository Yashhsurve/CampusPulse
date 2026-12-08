# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: campuspulse.spec.js >> CampusPulse Role Switch, Sidebar Parity & Micro-Interactions >> brand-to-role-switch gap is identical (<=1px) in Student and Admin mode and ADMIN MODE is hidden from AT in student mode
- Location: tests\e2e\campuspulse.spec.js:55:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: "visible"
Received: "hidden"
```

# Page snapshot

```yaml
- generic [ref=f3e1]:
  - link "Skip to main content" [ref=f3e2] [cursor=pointer]:
    - /url: "#main-content"
  - generic [ref=f3e3]:
    - complementary "Workspace navigation and controls" [ref=f3e4]:
      - generic [ref=f3e5]:
        - generic [ref=f3e9]:
          - generic [ref=f3e10]: CampusPulse
          - generic [ref=f3e11]: ADMIN MODE
        - group "Switch user role" [ref=f3e13]:
          - button "Student" [ref=f3e14] [cursor=pointer]
          - button "Admin" [pressed] [ref=f3e15] [cursor=pointer]
      - tablist "Primary modules" [ref=f3e16]:
        - tab "Triage Queue" [selected] [ref=f3e17] [cursor=pointer]:
          - generic [aria-hidden] [ref=f3e20]: Triage
        - tab "Academic Calendar" [ref=f3e21] [cursor=pointer]:
          - generic [aria-hidden] [ref=f3e24]: Calendar
        - tab "Attendance Overview" [ref=f3e25] [cursor=pointer]:
          - generic [aria-hidden] [ref=f3e31]: Attendance
        - tab "Analytics" [ref=f3e32] [cursor=pointer]:
          - generic [aria-hidden] [ref=f3e34]: Analytics
      - generic [ref=f3e35]:
        - generic "Server AI connection status" [ref=f3e37]: "AI: Gemini Live"
        - button "Reset Demo Data" [ref=f3e40] [cursor=pointer]
    - generic [ref=f3e45]:
      - main [ref=f3e46]:
        - generic [ref=f3e47]: Switched to Admin View.
        - tabpanel "Triage Queue" [ref=f3e48]:
          - generic [ref=f3e49]:
            - generic [ref=f3e50]:
              - heading "Admin Grievance Triage Queue" [active] [level=1] [ref=f3e51]
              - paragraph [ref=f3e52]: Sorted deterministically by SLA breach state, priority score (Urgency x Safety Risk x Repeat Count), and ticket age.
            - generic [ref=f3e53]: 3 Resolved · Avg 16h 40m
          - region "Grievance KPI summary filters" [ref=f3e55]:
            - button "Active Tickets 7 5 in Nilgiri Hostel" [ref=f3e56] [cursor=pointer]:
              - generic [ref=f3e57]: Active Tickets
              - strong [ref=f3e61]: "7"
              - generic [ref=f3e62]: 5 in Nilgiri Hostel
            - button "SLA Breached (Active) 3 3 in Nilgiri Hostel" [ref=f3e63] [cursor=pointer]:
              - generic [ref=f3e64]: SLA Breached (Active)
              - strong [ref=f3e68]: "3"
              - generic [ref=f3e69]: 3 in Nilgiri Hostel
            - 'button "Active Hotspots 1 Top: Nilgiri Hostel" [ref=f3e70] [cursor=pointer]':
              - generic [ref=f3e71]: Active Hotspots
              - strong [ref=f3e76]: "1"
              - generic [ref=f3e77]: "Top: Nilgiri Hostel"
            - 'button "Avg Resolution Time 16h 40m Target: under 12h · 3 resolved" [ref=f3e78] [cursor=pointer]':
              - generic [ref=f3e79]: Avg Resolution Time
              - strong [ref=f3e84]: 16h 40m
              - generic [ref=f3e85]: "Target: under 12h · 3 resolved"
          - region "Repeat-Issue & Hotspot Detection" [ref=f3e86]:
            - generic [ref=f3e87]:
              - heading "Repeat-Issue & Hotspot Detection" [level=2] [ref=f3e88]
              - generic [ref=f3e89]: Clusters with 2+ complaints at the same location & category
            - generic "Repeat-issue hotspot table" [ref=f3e90]:
              - table [ref=f3e91]:
                - rowgroup [ref=f3e92]:
                  - row [ref=f3e93]:
                    - columnheader "Location" [ref=f3e94]
                    - columnheader "Category" [ref=f3e95]
                    - columnheader "Department" [ref=f3e96]
                    - columnheader "Total" [ref=f3e97]
                    - columnheader "Active" [ref=f3e98]
                    - columnheader "Max Priority" [ref=f3e99]
                    - columnheader "Severity" [ref=f3e100]
                - rowgroup [ref=f3e101]:
                  - row [ref=f3e102]:
                    - cell "Location Nilgiri Hostel - Block A" [ref=f3e103]
                    - cell "Category IT & Wi-Fi" [ref=f3e104]
                    - cell "Department Computer Centre & Network" [ref=f3e105]
                    - cell "Total 3" [ref=f3e106]
                    - cell "Active 3" [ref=f3e107]
                    - cell "Max Priority 12" [ref=f3e108]:
                      - text: Max Priority
                      - generic [ref=f3e109]: "12"
                    - cell "Severity High" [ref=f3e110]:
                      - text: Severity
                      - generic [ref=f3e111]: High
          - region "Sorted Triage Queue (7)" [ref=f3e115]:
            - generic [ref=f3e116]:
              - heading "Sorted Triage Queue (7)" [level=2] [ref=f3e117]
              - generic [ref=f3e118]:
                - generic [ref=f3e119]: Filter by status
                - combobox "Filter by status" [ref=f3e120]:
                  - option "Active (Open / In Progress)" [selected]
                  - option "SLA Breached Only"
                  - option "Hotspot Tickets Only"
                  - option "Resolved"
                  - option "All Tickets"
                - generic [ref=f3e121]: Filter by department
                - combobox "Filter by department" [ref=f3e122]:
                  - option "All Departments" [selected]
                  - option "Academic & Lab Operations"
                  - option "Campus Security & Estate"
                  - option "Computer Centre & Network"
                  - option "Estate & Electrical Maintenance"
                  - option "Estate & Plumbing Services"
                  - option "Hostel Mess Committee"
            - generic [ref=f3e123]:
              - article [ref=f3e124]:
                - generic [ref=f3e125]:
                  - generic [ref=f3e126]:
                    - generic [ref=f3e127]:
                      - text: GRV-901 · Nilgiri Hostel - Block A · 08 Dec, 07:51
                      - heading "Exposed sparking junction box near Block A stairwell" [level=3] [ref=f3e128]
                    - generic [ref=f3e129]:
                      - button "Priority 15" [ref=f3e131]
                      - generic [ref=f3e132]: Open
                      - generic [ref=f3e137]: SLA Breached, 2h over
                  - paragraph [ref=f3e141]: Main corridor junction box on 2nd floor sparks whenever corridor lights switch on. Smells like burnt insulation.
                  - generic [ref=f3e142]:
                    - generic [ref=f3e143]:
                      - text: "Sentiment:"
                      - strong [ref=f3e144]: Urgent
                    - generic [ref=f3e145]: Breached by 2h (SLA 4h)
                    - generic [ref=f3e146]: "Classifier: seed"
                  - generic [ref=f3e147]:
                    - generic [ref=f3e148]:
                      - generic [ref=f3e149]: Status
                      - combobox "Status" [ref=f3e150]:
                        - option "Open" [selected]
                        - option "In Progress"
                        - option "Resolved"
                    - generic [ref=f3e151]:
                      - generic [ref=f3e152]: Resolution / Action Note
                      - textbox "Resolution / Action Note" [ref=f3e153]:
                        - /placeholder: Action taken or assignment note
                    - button "Save Update" [ref=f3e154] [cursor=pointer]
                - generic [ref=f3e155]:
                  - generic [ref=f3e156]:
                    - text: "Dept:"
                    - strong [ref=f3e157]: Estate & Electrical Maintenance
                    - text: · Electrical & Safety
                  - generic [ref=f3e158]: Urgency 5/5 | Safety 3x | Repeat 1x
                - img "SLA 0% remaining, breached" [ref=f3e159]
              - article [ref=f3e162]:
                - generic [ref=f3e163]:
                  - generic [ref=f3e164]:
                    - generic [ref=f3e165]:
                      - text: GRV-903 · Nilgiri Hostel - Block A · 07 Dec, 09:51
                      - heading "Wi-Fi packet loss in Hostel Block A rooms 201-230" [level=3] [ref=f3e166]
                    - generic [ref=f3e167]:
                      - button "Priority 9" [ref=f3e169]
                      - generic [ref=f3e170]: Open
                      - generic [ref=f3e175]: SLA Breached, 4h over
                  - paragraph [ref=f3e179]: CampusNet 5GHz drops every 10 minutes after 20:00 IST, making online coding tests impossible.
                  - generic [ref=f3e180]:
                    - generic [ref=f3e181]:
                      - text: "Sentiment:"
                      - strong [ref=f3e182]: Frustrated
                    - generic [ref=f3e183]: Breached by 4h (SLA 24h)
                    - generic [ref=f3e184]: "Classifier: seed"
                  - generic [ref=f3e185]:
                    - generic [ref=f3e186]:
                      - generic [ref=f3e187]: Status
                      - combobox "Status" [ref=f3e188]:
                        - option "Open" [selected]
                        - option "In Progress"
                        - option "Resolved"
                    - generic [ref=f3e189]:
                      - generic [ref=f3e190]: Resolution / Action Note
                      - textbox "Resolution / Action Note" [ref=f3e191]:
                        - /placeholder: Action taken or assignment note
                    - button "Save Update" [ref=f3e192] [cursor=pointer]
                - generic [ref=f3e193]:
                  - generic [ref=f3e194]:
                    - text: "Dept:"
                    - strong [ref=f3e195]: Computer Centre & Network
                    - text: · IT & Wi-Fi
                  - generic [ref=f3e196]: Urgency 3/5 | Safety 1x | Repeat 3x
                - img "SLA 0% remaining, breached" [ref=f3e197]
              - article [ref=f3e200]:
                - generic [ref=f3e201]:
                  - generic [ref=f3e202]:
                    - generic [ref=f3e203]:
                      - text: GRV-902 · Nilgiri Hostel - Block A · 07 Dec, 23:51
                      - heading "Water cooler leaking and contaminated taste on Floor 2" [level=3] [ref=f3e204]
                    - generic [ref=f3e205]:
                      - button "Priority 8" [ref=f3e207]
                      - generic [ref=f3e208]: In Progress
                      - generic [ref=f3e213]: SLA Breached, 2h over
                  - paragraph [ref=f3e217]: Drinking water cooler near Room 214 has been leaking onto the hallway floor for two days and tastes metallic.
                  - generic [ref=f3e218]:
                    - generic [ref=f3e219]:
                      - text: "Sentiment:"
                      - strong [ref=f3e220]: Frustrated
                    - generic [ref=f3e221]: Breached by 2h (SLA 12h)
                    - generic [ref=f3e222]: "Classifier: seed"
                  - generic [ref=f3e223]:
                    - generic [ref=f3e224]:
                      - generic [ref=f3e225]: Status
                      - combobox "Status" [ref=f3e226]:
                        - option "Open"
                        - option "In Progress" [selected]
                        - option "Resolved"
                    - generic [ref=f3e227]:
                      - generic [ref=f3e228]: Resolution / Action Note
                      - textbox "Resolution / Action Note" [ref=f3e229]:
                        - /placeholder: Action taken or assignment note
                        - text: Plumber assigned; filter cartridge replacement ordered.
                    - button "Save Update" [ref=f3e230] [cursor=pointer]
                - generic [ref=f3e231]:
                  - generic [ref=f3e232]:
                    - text: "Dept:"
                    - strong [ref=f3e233]: Estate & Plumbing Services
                    - text: · Water & Plumbing
                  - generic [ref=f3e234]: Urgency 4/5 | Safety 2x | Repeat 1x
                - img "SLA 0% remaining, breached" [ref=f3e235]
              - article [ref=f3e238]:
                - generic [ref=f3e239]:
                  - generic [ref=f3e240]:
                    - generic [ref=f3e241]:
                      - text: GRV-905 · Kaveri Girls Hostel · 08 Dec, 10:51
                      - heading "Streetlight out near Kaveri Hostel back gate path" [level=3] [ref=f3e242]
                    - generic [ref=f3e243]:
                      - button "Priority 15" [ref=f3e245]
                      - generic [ref=f3e246]: In Progress
                      - generic [ref=f3e251]: Due Soon
                  - paragraph [ref=f3e256]: Two consecutive LED poles behind Kaveri Hostel are dark after 18:30 IST; visibility is very poor.
                  - generic [ref=f3e257]:
                    - generic [ref=f3e258]:
                      - text: "Sentiment:"
                      - strong [ref=f3e259]: Urgent
                    - generic [ref=f3e260]: 1h remaining (SLA 4h)
                    - generic [ref=f3e261]: "Classifier: seed"
                  - generic [ref=f3e262]:
                    - generic [ref=f3e263]:
                      - generic [ref=f3e264]: Status
                      - combobox "Status" [ref=f3e265]:
                        - option "Open"
                        - option "In Progress" [selected]
                        - option "Resolved"
                    - generic [ref=f3e266]:
                      - generic [ref=f3e267]: Resolution / Action Note
                      - textbox "Resolution / Action Note" [ref=f3e268]:
                        - /placeholder: Action taken or assignment note
                        - text: Security patrol posted; electrician scheduled tonight.
                    - button "Save Update" [ref=f3e269] [cursor=pointer]
                - generic [ref=f3e270]:
                  - generic [ref=f3e271]:
                    - text: "Dept:"
                    - strong [ref=f3e272]: Campus Security & Estate
                    - text: · Campus Security
                  - generic [ref=f3e273]: Urgency 5/5 | Safety 3x | Repeat 1x
                - img "SLA 25% remaining" [ref=f3e274]
              - article [ref=f3e277]:
                - generic [ref=f3e278]:
                  - generic [ref=f3e279]:
                    - generic [ref=f3e280]:
                      - text: GRV-909 · Nilgiri Hostel - Block A · 08 Dec, 04:51
                      - heading "Hostel Block A floor 3 Wi-Fi AP blinking red and unreachable" [level=3] [ref=f3e281]
                    - generic [ref=f3e282]:
                      - button "Priority 12" [ref=f3e284]
                      - generic [ref=f3e285]: In Progress
                      - generic [ref=f3e290]: On Track
                  - paragraph [ref=f3e295]: Access point AP-NIL-3B in Block A corridor refuses DHCP leases since morning.
                  - generic [ref=f3e296]:
                    - generic [ref=f3e297]:
                      - text: "Sentiment:"
                      - strong [ref=f3e298]: Urgent
                    - generic [ref=f3e299]: 3h remaining (SLA 12h)
                    - generic [ref=f3e300]: "Classifier: seed"
                  - generic [ref=f3e301]:
                    - generic [ref=f3e302]:
                      - generic [ref=f3e303]: Status
                      - combobox "Status" [ref=f3e304]:
                        - option "Open"
                        - option "In Progress" [selected]
                        - option "Resolved"
                    - generic [ref=f3e305]:
                      - generic [ref=f3e306]: Resolution / Action Note
                      - textbox "Resolution / Action Note" [ref=f3e307]:
                        - /placeholder: Action taken or assignment note
                        - text: Network technician inspecting PoE switch.
                    - button "Save Update" [ref=f3e308] [cursor=pointer]
                - generic [ref=f3e309]:
                  - generic [ref=f3e310]:
                    - text: "Dept:"
                    - strong [ref=f3e311]: Computer Centre & Network
                    - text: · IT & Wi-Fi
                  - generic [ref=f3e312]: Urgency 4/5 | Safety 1x | Repeat 3x
                - img "SLA 25% remaining" [ref=f3e313]
              - article [ref=f3e316]:
                - generic [ref=f3e317]:
                  - generic [ref=f3e318]:
                    - generic [ref=f3e319]:
                      - text: GRV-910 · Nilgiri Hostel - Block A · 08 Dec, 02:51
                      - heading "Zero Wi-Fi signal in Nilgiri Block A study room" [level=3] [ref=f3e320]
                    - generic [ref=f3e321]:
                      - button "Priority 9" [ref=f3e323]
                      - generic [ref=f3e324]: Open
                      - generic [ref=f3e329]: On Track
                  - paragraph [ref=f3e334]: Students cannot access LMS or submit lab uploads from Block A ground floor study lounge.
                  - generic [ref=f3e335]:
                    - generic [ref=f3e336]:
                      - text: "Sentiment:"
                      - strong [ref=f3e337]: Frustrated
                    - generic [ref=f3e338]: 13h remaining (SLA 24h)
                    - generic [ref=f3e339]: "Classifier: seed"
                  - generic [ref=f3e340]:
                    - generic [ref=f3e341]:
                      - generic [ref=f3e342]: Status
                      - combobox "Status" [ref=f3e343]:
                        - option "Open" [selected]
                        - option "In Progress"
                        - option "Resolved"
                    - generic [ref=f3e344]:
                      - generic [ref=f3e345]: Resolution / Action Note
                      - textbox "Resolution / Action Note" [ref=f3e346]:
                        - /placeholder: Action taken or assignment note
                    - button "Save Update" [ref=f3e347] [cursor=pointer]
                - generic [ref=f3e348]:
                  - generic [ref=f3e349]:
                    - text: "Dept:"
                    - strong [ref=f3e350]: Computer Centre & Network
                    - text: · IT & Wi-Fi
                  - generic [ref=f3e351]: Urgency 3/5 | Safety 1x | Repeat 3x
                - img "SLA 54% remaining" [ref=f3e352]
              - article [ref=f3e355]:
                - generic [ref=f3e356]:
                  - generic [ref=f3e357]:
                    - generic [ref=f3e358]:
                      - text: GRV-904 · Central Mess Hall · 08 Dec, 03:51
                      - heading "Undercooked chapatis and missing evening hygiene checks" [level=3] [ref=f3e359]
                    - generic [ref=f3e360]:
                      - button "Priority 8" [ref=f3e362]
                      - generic [ref=f3e363]: Open
                      - generic [ref=f3e368]: Due Soon
                  - paragraph [ref=f3e373]: Evening dinner batch at 20:30 served undercooked chapatis and wet serving trays near counter 2.
                  - generic [ref=f3e374]:
                    - generic [ref=f3e375]:
                      - text: "Sentiment:"
                      - strong [ref=f3e376]: Frustrated
                    - generic [ref=f3e377]: 2h remaining (SLA 12h)
                    - generic [ref=f3e378]: "Classifier: seed"
                  - generic [ref=f3e379]:
                    - generic [ref=f3e380]:
                      - generic [ref=f3e381]: Status
                      - combobox "Status" [ref=f3e382]:
                        - option "Open" [selected]
                        - option "In Progress"
                        - option "Resolved"
                    - generic [ref=f3e383]:
                      - generic [ref=f3e384]: Resolution / Action Note
                      - textbox "Resolution / Action Note" [ref=f3e385]:
                        - /placeholder: Action taken or assignment note
                    - button "Save Update" [ref=f3e386] [cursor=pointer]
                - generic [ref=f3e387]:
                  - generic [ref=f3e388]:
                    - text: "Dept:"
                    - strong [ref=f3e389]: Hostel Mess Committee
                    - text: · Mess & Food
                  - generic [ref=f3e390]: Urgency 4/5 | Safety 2x | Repeat 1x
                - img "SLA 17% remaining" [ref=f3e391]
      - contentinfo [ref=f3e394]:
        - generic [ref=f3e395]:
          - generic [ref=f3e396]: CampusPulse · Local Demo State (persisted in browser storage)
          - generic [ref=f3e397]: AI proposes classification; deterministic code verifies routing, scores, schedules & SLAs.
```

# Test source

```ts
  1   | /**
  2   |  * Playwright E2E, Responsive Regression & Axe Accessibility Suite for CampusPulse.
  3   |  * Emulates prefers-reduced-motion: reduce for deterministic DOM assertions.
  4   |  */
  5   | 
  6   | import { test, expect } from '@playwright/test';
  7   | import AxeBuilder from '@axe-core/playwright';
  8   | 
  9   | test.use({ reducedMotion: 'reduce' });
  10  | 
  11  | const VIEWPORT_WIDTHS = [320, 360, 375, 390, 412, 480, 600, 768, 1024, 1440];
  12  | 
  13  | test.describe('CampusPulse Role Switch, Sidebar Parity & Micro-Interactions', () => {
  14  |   test('rapid role toggling settles cleanly on latest state, nav items, data-role, and h1 focus', async ({ page }) => {
  15  |     await page.setViewportSize({ width: 1440, height: 900 });
  16  |     await page.goto('/');
  17  | 
  18  |     await page.click('#role-admin-btn');
  19  |     await page.click('#role-student-btn');
  20  |     await page.click('#role-admin-btn');
  21  |     await page.click('#role-student-btn');
  22  |     await page.click('#role-admin-btn');
  23  | 
  24  |     await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
  25  |     await expect(page.locator('#role-admin-btn')).toHaveAttribute('aria-pressed', 'true');
  26  |     await expect(page.locator('#admin-mode-badge')).toHaveAttribute('aria-hidden', 'false');
  27  | 
  28  |     const visibleNavLabels = await page.locator('.nav-tab:not([hidden]) .nav-label-full').allTextContents();
  29  |     expect(visibleNavLabels).toEqual([
  30  |       'Triage Queue',
  31  |       'Academic Calendar',
  32  |       'Attendance Overview',
  33  |       'Analytics'
  34  |     ]);
  35  | 
  36  |     await expect(page.locator('#tab-grievance')).toHaveAttribute('aria-current', 'page');
  37  |     await expect(page.locator('#panel-grievance h1')).toBeFocused();
  38  | 
  39  |     const overflowDesktop = await page.evaluate(
  40  |       () => document.documentElement.scrollWidth > window.innerWidth
  41  |     );
  42  |     expect(overflowDesktop).toBe(false);
  43  | 
  44  |     await page.setViewportSize({ width: 360, height: 800 });
  45  |     await page.click('#role-student-btn');
  46  |     await expect(page.locator('html')).toHaveAttribute('data-role', 'student');
  47  |     await expect(page.locator('#panel-grievance h1')).toBeFocused();
  48  | 
  49  |     const overflowMobile = await page.evaluate(
  50  |       () => document.documentElement.scrollWidth > window.innerWidth
  51  |     );
  52  |     expect(overflowMobile).toBe(false);
  53  |   });
  54  | 
  55  |   test('brand-to-role-switch gap is identical (<=1px) in Student and Admin mode and ADMIN MODE is hidden from AT in student mode', async ({ page }) => {
  56  |     for (const vp of [
  57  |       { width: 1440, height: 900 },
  58  |       { width: 360, height: 800 }
  59  |     ]) {
  60  |       await page.setViewportSize(vp);
  61  |       await page.goto('/');
  62  |       await page.evaluate(() => localStorage.clear());
  63  |       await page.reload();
  64  | 
  65  |       const measureGap = async () =>
  66  |         page.evaluate(() => {
  67  |           const brand = document.querySelector('.brand-row')?.getBoundingClientRect();
  68  |           const role = document.querySelector('.role-switch')?.getBoundingClientRect();
  69  |           const topBar = document.querySelector('.sidebar-top')?.getBoundingClientRect();
  70  |           const badge = document.getElementById('admin-mode-badge');
  71  |           const subtitle = document.querySelector('.brand-subtitle');
  72  |           const badgeStyle = badge ? getComputedStyle(badge) : null;
  73  |           return {
  74  |             verticalGap: (role?.top || 0) - (brand?.bottom || 0),
  75  |             horizontalGap: (role?.left || 0) - (brand?.right || 0),
  76  |             roleTopY: role?.top || 0,
  77  |             topBarHeight: topBar?.height || 0,
  78  |             badgeVisibility: badgeStyle?.visibility,
  79  |             badgeAriaHidden: badge?.getAttribute('aria-hidden'),
  80  |             subtitleAriaHidden: subtitle?.getAttribute('aria-hidden')
  81  |           };
  82  |         });
  83  | 
  84  |       const studentMetrics = await measureGap();
  85  |       expect(studentMetrics.badgeVisibility).toBe('hidden');
  86  |       expect(studentMetrics.badgeAriaHidden).toBe('true');
  87  |       expect(studentMetrics.subtitleAriaHidden).toBe('false');
  88  | 
  89  |       await page.click('#role-admin-btn');
  90  |       await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
  91  |       const adminMetrics = await measureGap();
  92  | 
> 93  |       expect(adminMetrics.badgeVisibility).toBe('visible');
      |                                            ^ Error: expect(received).toBe(expected) // Object.is equality
  94  |       expect(adminMetrics.badgeAriaHidden).toBe('false');
  95  |       expect(adminMetrics.subtitleAriaHidden).toBe('true');
  96  |       if (vp.width >= 1024) {
  97  |         expect(Math.abs(studentMetrics.verticalGap - adminMetrics.verticalGap)).toBeLessThanOrEqual(1);
  98  |       } else {
  99  |         expect(Math.abs(studentMetrics.roleTopY - adminMetrics.roleTopY)).toBeLessThanOrEqual(1);
  100 |         expect(Math.abs(studentMetrics.topBarHeight - adminMetrics.topBarHeight)).toBeLessThanOrEqual(1);
  101 |       }
  102 |     }
  103 |   });
  104 | 
  105 |   test('micro-interactions items 1, 2, 3, and 7 assert final DOM states and ARIA attributes', async ({ page }) => {
  106 |     await page.setViewportSize({ width: 1440, height: 900 });
  107 |     await page.goto('/');
  108 | 
  109 |     const initialOpenText = await page.locator('#panel-grievance .kpi-value').nth(1).textContent();
  110 |     expect(Number(initialOpenText?.trim())).toBeGreaterThan(0);
  111 | 
  112 |     await page.route('**/api/ai', async (route) => {
  113 |       await new Promise((r) => setTimeout(r, 80));
  114 |       await route.fulfill({
  115 |         status: 200,
  116 |         contentType: 'application/json',
  117 |         body: JSON.stringify({
  118 |           category: 'IT & Wi-Fi',
  119 |           urgency: 4,
  120 |           sentiment: 'Urgent',
  121 |           reason: 'Network outage in hostel.',
  122 |           source: 'fallback'
  123 |         })
  124 |       });
  125 |     });
  126 | 
  127 |     await page.fill('#grv-title', 'Playwright router check');
  128 |     await page.selectOption('#grv-location', 'Nilgiri Hostel - Block A');
  129 |     await page.fill('#grv-description', 'Router in corridor room 204 offline since morning.');
  130 |     await page.click('#grv-submit-btn');
  131 | 
  132 |     await expect(page.locator('#grv-submit-btn')).toHaveAttribute('aria-busy', 'true');
  133 |     await expect(page.locator('#panel-grievance')).toContainText('Playwright router check');
  134 |     await expect(page.locator('#toast-region [role="status"]')).toBeVisible();
  135 | 
  136 |     await page.click('#role-admin-btn');
  137 |     await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
  138 |     const firstCard = page.locator('.queue-card').first();
  139 |     await firstCard.locator('select[name="status"]').selectOption('In Progress');
  140 |     await firstCard.locator('input[name="adminNote"]').fill('Technician dispatched');
  141 |     await firstCard.locator('button[type="submit"]').click();
  142 |     await expect(firstCard).toContainText('In Progress');
  143 |     await expect(firstCard.locator('input[name="adminNote"]')).toHaveValue('Technician dispatched');
  144 | 
  145 |     await page.click('#tab-calendar');
  146 |     await page.click('#cal-publish-btn');
  147 |     const toast = page.locator('#toast-region [role="status"]');
  148 |     await expect(toast).toBeVisible();
  149 |     await expect(toast).toContainText('Published');
  150 |     await toast.locator('.toast-close').press('Enter');
  151 |     await expect(toast).toHaveCount(0);
  152 |   });
  153 | });
  154 | 
  155 | test.describe('Responsive Layout Regression Matrix (Both Roles, All Modules)', () => {
  156 |   test('all viewports 320-1440px, landscape 667x375, and 200% zoom pass width, overflow, targets, and stacked tables', async ({ page }) => {
  157 |     await page.goto('/');
  158 | 
  159 |     for (const role of ['student', 'admin']) {
  160 |       if (role === 'admin') {
  161 |         await page.click('#role-admin-btn');
  162 |         await expect(page.locator('html')).toHaveAttribute('data-role', 'admin');
  163 |       }
  164 | 
  165 |       const tabs = role === 'student'
  166 |         ? ['#tab-grievance', '#tab-planner', '#tab-attendance', '#tab-analytics']
  167 |         : ['#tab-grievance', '#tab-calendar', '#tab-admin-attendance', '#tab-analytics'];
  168 | 
  169 |       for (const tabSelector of tabs) {
  170 |         await page.click(tabSelector);
  171 |         await expect(page.locator(tabSelector)).toHaveAttribute('aria-current', 'page');
  172 | 
  173 |         for (const w of VIEWPORT_WIDTHS) {
  174 |           await page.setViewportSize({ width: w, height: 800 });
  175 | 
  176 |           const check = await page.evaluate(() => {
  177 |             const doc = document.documentElement;
  178 |             const main = document.getElementById('main-content');
  179 |             const panel = document.querySelector('.module-panel:not([hidden])');
  180 |             const h1 = panel?.querySelector('h1');
  181 |             const topBar = document.querySelector('.sidebar-top');
  182 |             const roleSwitch = document.querySelector('.role-switch');
  183 |             const navTabs = document.querySelector('.nav-tabs');
  184 |             const adminBadge = document.getElementById('admin-mode-badge');
  185 | 
  186 |             const mainRect = main?.getBoundingClientRect();
  187 |             const h1Rect = h1?.getBoundingClientRect();
  188 |             const h1LineHeight = h1 ? parseFloat(getComputedStyle(h1).lineHeight) || 28 : 28;
  189 |             const h1Lines = h1Rect ? Math.round(h1Rect.height / h1LineHeight) : 1;
  190 | 
  191 |             // Check interactive touch targets on <640px
  192 |             const smallTargets = [];
  193 |             if (window.innerWidth < 640 && panel) {
```