Now visitors must be able to order, and Nora must see the orders.

- A visitor opens /order, chooses products, gives name, phone number and pickup day, and sends the order.
- Nora opens /admin and sees all orders, the next pickup day first.
- Nora can change an order: status (new, ready, collected), pickup day, and how many of each product.
- Nora can delete an order.
- The orders are still there after a restart.

The server is in the folder server: Node.js 22 with its built-in web server and its built-in SQLite.
It runs on port 4710 and also delivers the finished Angular app.
While I develop, "npm start" on port 4200 passes /api on to port 4710.

Do not write code yet. Give me a short plan: the files in their layers, the data of one order, the addresses of the server.
Then ask me the questions where a wrong guess would hurt us. Five questions at most.
