I tested the website like a visitor, like Nora, and like a stranger. All your tests are green, and almost everything works.
These four things are wrong. For each one: what I did, what happened, and what I expected.

1. It is Saturday. The button on the home page says "Order for tomorrow", but on Sunday we are closed.
   Expected: the button names the first day that is really possible, for example "Order for Tuesday". The same after 18:00.
2. I opened /nothing. The page is empty. Expected: one friendly sentence and a link to the home page.
3. After an order there is a thick box around the words "Thank you for your order".
   Expected: no box there. But people who use the keyboard must still see where they are on all buttons and fields.
4. On a tablet, 900 pixels wide, the button "Collected" breaks into "Collect" and "ed". Expected: the word stays together.

First find the cause of each problem. Repair the causes, and nothing else.
For number 1, first write a test that fails, then repair, then show that it passes.
At the end, tell me for each number: the cause in one line, and how I can see that it is repaired.
