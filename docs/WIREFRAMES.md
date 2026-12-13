# Low-fidelity wireframes

## Storefront (`/`)
```
+--------------------------------------------------------------+
| [Ctech]   Movies   My Bookings   Analytics & Ops   [Sign In] |
+--------------------------------------------------------------+
|  HERO: featured movie banner                [Book now]        |
|  Filters: ( Now showing | Coming soon )  [Branch v] [Format v] |
|  +--------+ +--------+ +--------+ +--------+                  |
|  | poster | | poster | | poster | | poster |                  |
|  | title  | | title  | | title  | | title  |                  |
|  |[Book]  | |[Book]  | |[Remind]| |[Book]  |                  |
|  +--------+ +--------+ +--------+ +--------+                  |
+--------------------------------------------------------------+
```
## Booking modal
```
+--------------------- Movie title ------------------------[X]-+
| Branch [Cairo v]  Format [Premiere v]  Time [08:00 PM v]      |
|                 ===== SCREEN =====                            |
|   A1 A2 A3 A4        (free / held / sold / mine)              |
|   B1 B2 B3 B4                                                 |
| Snacks: [Popcorn - +] [Cola - +]                              |
| Total 360 EGP                          [Confirm booking]      |
+---------------------------------------------------------------+
```
## Login (`/login`)
```
+--------------------------+
|   Sign In to Ctech       |
|  Email    [__________]   |
|  Password [__________](o)|
|  [ Sign In ] [ Google ]  |
|  No account? Sign Up     |
+--------------------------+
```
## My Bookings (`/bookings`)
```
Filters: [Branch v] [Status v]
| Code | Movie | Branch | Seats | Total | Status | [Ticket][Cancel] |
                              < 1 2 3 >
```
## Dashboard (`/dashboard`, staff/admin)
```
[Total revenue] [Bookings] [Cancelled] [Occupancy]
[ Revenue by branch (bar chart) ]  [ Top movies (bars) ]
Bookings table: [search] [branch v] [status v]   < pagination >
Reports: [Generate CSV]  job list (queued/processing/done)
Publish movie: title, duration, genres, language, synopsis, [poster file]
Users (super admin): table with role selector
```
Mobile (375 px): primary links move to a second navbar row, tables scroll horizontally, modal becomes full-screen.
