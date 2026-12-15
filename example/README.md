# Bookshop demo

[First tour with screenshots](../docs/first-tour.md) · [Türkçe ilk tur](../docs/first-tour.tr.md)

Run `dartatlas --demo --lang en` from any directory. To keep saved paths available across runs, generate the map at a stable location and open it in the same browser profile.

```sh
dartatlas --demo --lang en --no-open -o bookshop.html
```

Open `bookshop.html` and choose **First tour** for five stops on the map. You can leave at any time and try the exercises below.

## Data journey

Open **Data journey → Guide → BookPage**, select `rawIsbn` and choose **Where to?**. Compare the JSON key `book_isbn`, the catalog endpoint and the reading list write. Play a path, return and choose a different branch. Switch to **Code view**, choose a new value, search the whole project for `BookCubit.load isbn` and choose **Where from?** to follow the parameter upstream to `rawIsbn`.

## Screen route

1. In **Screens**, select `LibraryPage` and click **Start route**.
2. Select `BookPage`, click **Finish here**, then **Play**.
3. On the second step, open **Service paths**. Follow the moving dot in **Map** or switch to **Full path** to see all seven steps.
4. Choose **Back to route** to resume at `BookPage`. Return to the map and save the route. Reopen it from **Saved paths** in Screens or Flows.

Saved routes live in browser storage. Copying the HTML alone does not transfer them.

## Button callback

In **Screens → BookPage → Screen contents**, search for `onPressed`. Play the branch to `BookCubit.load`, select the last step and open **Service paths**. **Back to route** resumes at the call.

## Code path

In Architecture, find `BookCubit.load` and choose **Set start**. Find `ReadingList.save` and choose **Set end**. The path goes through `BookCubit.remember`. Return to the start. Under **Flows**, follow the two branches to the catalog and the reading list. Play the seven-step request and inspect the dashed default bindings. Then select `ReadingList.save` and inspect **Impact analysis**.

The example uses synthetic Dart types and a no-op transport. It requires no Flutter SDK, credentials or network connection. The demo explicitly enables Flutter pattern detection. To run the example as an ordinary Dart program, use `dart run bin/main.dart` inside this folder.

## Refresh the downloadable example

From the repository root, run `dart bin/dartatlas.dart --demo --lang en --no-open --output docs/bookshop.html`. Use the bundled fictional example without editor paths or Git metadata. Check both tours after regenerating the file. Keep maps of real projects out of this directory.
