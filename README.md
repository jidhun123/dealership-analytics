# Dealership Analytics

An offline dashboard for vehicle sales, workshop backlogs, CRM attribution and spare parts margins. Run a month-end review from four CSV exports, or use the built-in fictional dealership to explore the reports.

**[Download the standalone dashboard](https://raw.githubusercontent.com/jidhun123/dealership-analytics/main/Dealership-Analytics.html)** and open the saved HTML file in a browser. If you see source code on GitHub, use **Download raw file** or download the repository ZIP and extract it. No account, API key, server or package installation is needed for the dashboard.

## A three-minute review

1. Open **Overview** with all branches selected. The sample covers 1 October to 24 December 2026. Choose an earlier date to reconstruct the month up to that day.
2. Open **Workshop**. At 24 December, 33 jobs carried forward plus 732 opened minus 728 closed leaves **37 open**. Six have been open for four days or more. Filter by an advisor or job ID.
3. Open **CRM**. Of 732 linked visits, **378** have a connected outbound call and a recorded booking. The remaining visits do not earn outbound credit.
4. Open **Parts**. The sample mirror line loses **₹1,309** despite positive sales. Compare selling price with purchase cost before changing prices.
5. Select **Export** for Excel-ready CSV files. Print the current view to paper or PDF using the browser.

These figures are synthetic examples. No real dealership or customer data is included.

## What the reports answer

| View | Question | Counting rule |
| --- | --- | --- |
| Overview | How is each branch performing? | Totals run from the first of the month through the selected date. Pending work is a snapshot. |
| Sales | How many new enquiries converted to bookings? | Follow the month’s enquiries through the cutoff. Show bookings and deliveries separately by event date. |
| Workshop | Which job cards need follow-up? | Include all jobs open at day-end, even if they started before the month. Bill service revenue on closure. |
| CRM | Which arrivals can be traced to outbound work? | Link each arrival to one contact in the same branch. Require an outbound connection and booking. |
| Parts | Which products sold below cost? | Net off returns and calculate gross profit and margin by part. |

## Use your own exports

Select **Import CSV** and download the four sample files to see the format. Replace the sample rows, keep the headers and select all four files together. A header-only file is valid for an empty department. See [the column guide](DATA.md) for required fields, date rules and examples.

The dashboard processes files in the current tab. Reloading restores the sample. Exports and printed copies stay wherever you save them. Use anonymous IDs and store business exports outside the public source folder. The app has no account management, database or access controls.

## Automate a daily report

Use Node.js 20 or newer for the optional command line tools. There are no npm dependencies.

```sh
node report.mjs --demo --out reports/demo
node report.mjs --input reports/demo/example-input --date 2026-12-24 --branch "Hill Road" --out reports/hill-road
```

The command writes seven UTF-8 CSVs for Excel. Each run needs a new output folder to protect previous reports. Omit the branch for network totals. Omit the date for the last event date in the input. Each demo run also writes the four input files in an `example-input` subfolder.

For repeated reporting, run the command through your local scheduler with a dated destination. The [PowerShell example](examples/daily.ps1) uses the local date and a timestamped directory. Never place real records in a public repository.

## Development

```sh
node build.mjs
node --test
```

The tests cover business-rule calculations, CSV validation, the offline dashboard, and command-line exports, re-imports, malformed input and overwrite protection. GitHub Actions runs the test suite on Node.js 20 and 24 and verifies that the committed standalone dashboard matches a fresh build.

The browser and command line share [one calculation engine](src/engine.mjs). The build embeds that engine, the sample generator, markup and styles in a portable HTML file. Rebuild after edits. Read [the contribution guide](CONTRIBUTING.md) before opening a pull request.

## Limitations

The import expects a single currency (INR), one business date per event and one contact per attributed arrival. The latest recorded job reason is shown even in historical views. Sales data represents one enquiry per row and has no cancellation history. Historical results are reliable only when the source includes carry-in and the relevant original events. Service invoices can include the same parts as the parts ledger, so these figures must not be added as a revenue total.

## Licence

[MIT](LICENSE). The project includes AI-assisted code and documentation. Review business rules against your own records before using the results for operational decisions.
