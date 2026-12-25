# Input and calculation guide

Export four UTF-8 comma-separated files. Column order may vary. Headers and categorical values are case-sensitive. Use ISO dates such as `2026-12-04`, plain rupees such as `1725.50` and stable text IDs. Avoid thousands separators, currency symbols, personal names and contact details. Quote fields containing commas. Use labels no longer than 150 characters. The browser accepts a batch of up to 20 MiB.

Each ID is unique across all branches of its file. Prefix it with a branch code if local IDs repeat. Use identical spelling for branch and staff labels. For aggregated views, use distinct labels for different people across branches. ID columns in Excel should be imported as text to preserve leading zeroes.

## sales.csv

```csv
lead_id,branch,enquired_on,executive,model,booked_on,retail_on
E1,North,2026-11-30,Exec 1,City 125,2026-12-01,2026-12-03
E2,North,2026-12-04,Exec 1,City 125,,
```

One row per lead. Booking and retail dates may be blank. A retail requires an earlier or same-day booking. The first lead counts as a December booking and retail, while the second is the only December enquiry. At 4 December the enquiry conversion rate is therefore 0%. No denominator produces a dash in the dashboard and a blank in exports.

## jobs.csv

```csv
job_id,branch,opened_on,closed_on,advisor,reason,labour,parts,other
J1,North,2026-11-30,2026-12-05,Advisor 1,Approval,575.50,820,0
J2,North,2026-12-01,,Advisor 2,Awaiting parts,0,0,0
```

One row per job. Closure and reason may be blank. All billing columns are required, nonnegative and zero until closure. Include earlier openings still relevant to this period. On 4 December both cards are open. On 5 December only J2 remains and ₹1,395.50 enters service revenue. Age is the number of calendar boundaries since opening. The four age groups are 0–1, 2–3, 4–7 and 8+ days. A job opened and closed on the same day has no pending balance that evening.

## crm.csv

```csv
call_id,branch,agent,called_on,source,connected,booked_on,job_id
C1,North,Agent 1,2026-11-28,outbound,yes,2026-11-29,J1
C2,North,Front desk,2026-12-01,walk-in,no,,J2
C3,North,Agent 1,2026-12-02,outbound,no,,
```

One row per contact. Allowed sources are `outbound`, `incoming`, `online` and `walk-in`. Connected must be `yes` or `no`. Leave the booking date empty if no booking was recorded and the job ID empty if the contact has no linked arrival. Use the job opening date as the visit date.

The importer rejects duplicate job references, missing jobs, branch mismatches and arrivals before the related contact or booking. Select the documented contact upstream if several calls precede a visit. The tool does not guess ownership from repeat visits. Calls count by contact date, connected outbound bookings by booking date and arrivals by job opening date. A linked visit without a successful outbound booking appears under other visits. Unlinked jobs remain in Workshop only. This rule measures documented links and cannot establish causality or entitlement to an incentive.

## parts.csv

```csv
line_id,branch,sold_on,part,quantity,unit_price,unit_cost
P1,North,2026-12-01,Air filter,3,420.50,315.25
P2,North,2026-12-02,Air filter,-1,420.50,315.25
```

One row per sale or return line. Use positive unit amounts, including on returns. Use a negative quantity to reverse the sale and cost. Zero unit values are allowed. Quantity is a nonzero integer between −9,999 and 9,999. Money fields accept up to nine whole digits and two decimals. Use the same tax basis for price and cost. Amounts are stored as integer paise. The sample above has two net units, net sales of ₹841.00 and gross profit of ₹210.50. Margin is total gross profit divided by positive net sales.

## Output

- `summary.csv` contains the date range, selected branch and all totals.
- `branches.csv` gives one row per branch.
- `daily.csv` includes dates without activity.
- `sales.csv`, `workshop.csv`, `crm.csv` and `parts.csv` contain executive, pending job, agent and product breakdowns respectively.

Keep outputs separate from inputs. Output columns ending in `_inr` are rupees. Those ending in `_pct` are percentage points, so 25 means 25%. In the overview, `spares_inr` is the parts component of closed jobs, while `net_inr` is from the parts ledger. Large headline amounts abbreviated with L use one lakh per ₹100,000. CSV amounts retain full precision to paise. The filters on branch and date apply to every export. The table search only affects viewing and printing.
