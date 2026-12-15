import 'catalog.dart';

class BookCubit {
  final CatalogRepository _catalog;
  final readingList = ReadingList();
  BookCubit({CatalogRepository? catalog})
    : _catalog = catalog ?? RemoteCatalog();

  void load(String isbn) {
    _catalog.fetch(isbn);
    remember(isbn);
  }

  void remember(String isbn) => readingList.save(isbn);
}

class BookPage {
  final rawIsbn = ' 123 ';

  void build() {
    final isbn = normalizeIsbn(rawIsbn);
    final query = BookQuery(isbn: isbn);
    BookButton(onPressed: () => BookCubit().load(isbn)).onPressed();
    query.toJson();
  }
}

class BookButton {
  final void Function() onPressed;
  BookButton({required this.onPressed});
}

class LibraryPage {
  void preview() => BookPage().build();
  void save() => BookCubit().remember('123');
}

String normalizeIsbn(String text) => text.trim();

class BookQuery {
  final String isbn;
  BookQuery({required this.isbn});

  Map<String, String> toJson() => {'book_isbn': isbn};
}
