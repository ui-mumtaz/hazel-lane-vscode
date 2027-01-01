The plan is good. My answers:
1. One password for Nora, checked by the server. We build it in a later step. Until then it runs only on my computer.
2. Until 18:00 the day before.
3. 14 days are too short for a birthday. Make it 28. Closed dates are in shared/closed-dates.json, start with 2027-01-01.
4. Yes, 20 of each product per order, no daily total.
5. Delete every order 30 days after its pickup day.

One thing is missing in your plan: the home page says "Please tell us about allergies when you order."
So an order needs a note field. It may stay empty.

Build only the first part now: the server, the database, and the page /order. Do not build /admin yet.

The form:
- Every field has a label. If something is wrong, say what is wrong next to the field, in plain words, and keep what the visitor already typed.
- The server checks everything again with the same rules from shared/, because a stranger can send data without our form.
- After a good order, show a thank-you with the order number, the products, the total and the pickup day.

Write tests for the order rules and for the server.
Add these scripts to package.json: "server" starts the server, "test:server" runs the server tests.
At the end, tell me how to start it, and give me five things that I should test by hand.
