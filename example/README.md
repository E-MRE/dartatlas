# Bookshop demo

Run `dartatlas --demo` from any directory. For a portable demo file use

```sh
dartatlas --demo --lang en --no-open -o bookshop.html
```

Search for `BookCubit.load`. Under **Flows**, follow the two branches to the catalog and the reading list. Play the seven-step request and inspect the dashed default bindings. Then select `ReadingList.save` and inspect **Impact analysis**.

The example uses synthetic Dart types and a no-op transport. It requires no Flutter SDK, credentials or network connection. The demo explicitly enables Flutter pattern detection. To run the example as an ordinary Dart program, use `dart run bin/main.dart` inside this folder.
