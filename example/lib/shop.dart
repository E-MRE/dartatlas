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
  void build() => BookCubit().load('123');
}

class LibraryPage {
  void preview() => BookPage().build();
  void save() => BookCubit().remember('123');
}
