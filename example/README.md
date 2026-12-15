# Bookshop demo

Run `dartatlas --demo --lang en` from any directory. To keep saved paths available across runs, generate the map at a stable location and open it in the same browser profile.

```sh
dartatlas --demo --lang en --no-open -o bookshop.html
```

Open `bookshop.html` and try both views.

## Screen route

1. In **Screens**, select `LibraryPage` and click **Start route**.
2. Select `BookPage`, click **Finish here**, then **Play**.
3. On the second step, open **Service paths**. Follow the moving dot in **Map** or switch to **Full path** to see all seven steps.
4. Choose **Back to route** to resume at `BookPage`. Return to the map and save the route. Reopen it from **Saved paths** in Screens or Flows.

Saved routes live in browser storage. Copying the HTML alone does not transfer them.

## Code path

Search for `BookCubit.load`. Under **Flows**, follow the two branches to the catalog and the reading list. Play the seven-step request and inspect the dashed default bindings. Then select `ReadingList.save` and inspect **Impact analysis**.

The example uses synthetic Dart types and a no-op transport. It requires no Flutter SDK, credentials or network connection. The demo explicitly enables Flutter pattern detection. To run the example as an ordinary Dart program, use `dart run bin/main.dart` inside this folder.
