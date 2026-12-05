# Cafe Inventory (MERN)

A cafe inventory system built with MongoDB, Express, React, and Node.

## Project structure

```
cafe-inventory/
  client/   React frontend (Vite)
  server/   Express + MongoDB API
```

## Configuration

Copy `server/.env.example` to `server/.env`, then set the MongoDB URI, the exact frontend origin, and a randomly generated session secret. Keep `.env` private and never commit it. Production must use HTTPS and an HTTPS `CLIENT_ORIGIN`. Stock quantity changes and their history are saved in MongoDB transactions, so use Atlas or a local replica set rather than a standalone MongoDB server.

## Run the application

```bash
cd server
npm install
npm run create-admin
npm run dev
```

The one-time Admin setup prompts for a name, email, and password in an interactive terminal. Password input is masked. Passwords must be 12–128 characters and include an uppercase letter, a lowercase letter, and a special character. It refuses to create another Admin and does not print passwords. Admin-created Staff accounts require a Gmail address and use a one-time password setup link that must be shared through a trusted channel.

In another terminal:

```bash
cd client
npm install
npm run dev
```

Then open http://localhost:5173.

## Demo suppliers and inventory

From `server`, run `npm run seed-demo-data` to add six clearly labeled demo suppliers and 15 sample inventory items with remote HTTPS photos. The demo suppliers use fictional contacts, reserved `.invalid` email addresses, and reserved fictional phone numbers; their records are marked as demo data. The seed adds 105 fictional usage and delivery records for the demo items so report recommendations can be previewed. Reports label these figures as sample data; do not use them for real purchasing decisions. The seed is safe to rerun, skips existing demo records, and leaves real supplier and stock history untouched. Images are loaded from Unsplash and require an internet connection.

## Linking inventory items to suppliers

Inventory items now use a MongoDB `supplierId` reference. Existing supplier-name text is retained for compatibility. To link legacy records safely, first run `cd server && npm run backfill-supplier-references` to preview the matches. This is a dry run; only unique supplier-name matches are proposed, while ambiguous or unmatched names are skipped. After reviewing the counts, run `npm run backfill-supplier-references -- --apply` from `server` to apply those links. The script does not overwrite existing references or remove the original supplier text.

Supplier email is optional, but when provided it must use `@gmail.com`. Demo suppliers may instead use reserved `.invalid` addresses that cannot receive email. Supplier phone numbers use a country selector and must be entered as digits without a leading zero; the selected country is stored with the number.

## Reorder recommendations

Use each inventory row's **Record stock activity** action to log usage or a delivery. Delivery records include the order and receipt dates so actual supplier lead time is measured; manual quantity edits are logged as adjustments and do not count as demand. Reports compare current reorder levels with recommendations using recent 30-day usage, up to 90 days of demand history, recorded delivery-time variability from the past year, and a 95% default service target (adjustable per SKU). The model assumes demand and lead-time variation are independent and uses a normal-distribution safety-stock estimate. It needs at least 30 calendar days since the first recorded usage, two usage records, and two completed deliveries before it recommends a point; otherwise it reports insufficient history. Levels more than 25% above the calculated point are flagged for excess-inventory risk, and levels more than 20% below it are flagged for stockout risk.

The inventory optimization report uses a 30-day review cycle. Minimum is the safety-stock buffer; target is the reorder point; maximum is the order-up-to level for supplier lead time plus the review period, using the selected service target. Items with enough history that are currently above this estimated maximum show a potential reduction and its value at recorded unit cost. Current inventory value is quantity times unit cost; annual carrying cost is estimated at 25% of that current value. These are planning estimates, not historical average costs or guaranteed savings, and do not account for purchase minimums, stock in transit, expiry, or upcoming promotions.

## Roles

- Admins can manage Staff accounts, fully manage inventory and suppliers, and view reports.
- Staff can view inventory, suppliers, and reports; they can add and edit inventory but cannot delete inventory or modify supplier/account data.
- API permissions are enforced by the server; frontend role-aware controls are for usability only.

Run the backend tests with `cd server && npm test`. Tests use an isolated in-memory MongoDB replica set and do not use the configured Brewstock database.
