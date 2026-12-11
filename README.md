# Tablekit

A SQLite database browser that runs entirely in the browser, in the style of TablePlus or DB Browser for SQLite. Built with React, TypeScript, Vite and [sql.js](https://github.com/sql-js/sql.js) (SQLite compiled to WebAssembly).

## What works today

- A sample store database (customers, products, orders, order items) generated on first load. All names and emails are made up (`Customer 001`, `customer001@example.com`).
- A table list with row counts
- A data view with paging (50 rows per page), click-to-sort columns and CSV export of the page
- A structure view showing each column's type, NOT NULL, default and primary key
- A SQL editor: run with Ctrl/Cmd + Enter, see the result grid, row count, rows changed and timing, plus SQLite error messages
- Query history (last 50) and CSV export of results
- Opening a `.sqlite` / `.db` file from disk and downloading the current database
- The database is saved in `localStorage` after every change

## Run it

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # SQL helper tests (runs SQLite in Node)
npm run build
```

## Project layout

```
src/
  db/
    sql.ts        schema queries, paging, running SQL, CSV
    sample.ts     the fake store database and example query
    store.ts      loading SQLite, persistence, file import, history
  ResultGrid.tsx  table of query results
  App.tsx         sidebar, data / structure / SQL views
```

## Known limits

- SQLite only, and only in the browser. There is no server or connection to Postgres or MySQL.
- Rows can't be edited in the grid; changes go through SQL.
- No autocomplete, syntax highlighting or schema diagram.
- Very large databases won't fit in `localStorage`; the app warns and you can download the file instead.
