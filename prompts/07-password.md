Now protect the orders with a password. Names and phone numbers are private.

- The page /admin, and every address of the server that shows, changes or deletes orders, works only after login.
- The password comes from an environment variable called ADMIN_PASSWORD. Never write a password in the code.
  If the variable is missing, the server does not start and says why.
- One simple login page, a route guard, and a logout button.
- After five wrong tries, wait one minute.
- Visitors can still order without a login.

Remember: hiding a page in Angular is not protection. The server must refuse.
At the end, show me in a small table which addresses are open and which are protected.
