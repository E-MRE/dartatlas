import 'transport.dart';

class BookEndpoints {
  String details(String isbn) => 'books/v1/$isbn';
}

abstract class CatalogRepository {
  void fetch(String isbn);
}

class RemoteCatalog implements CatalogRepository {
  final BookService service;
  RemoteCatalog({BookService? service}) : service = service ?? api;

  @override
  void fetch(String isbn) {
    service.send(endpoint: BookEndpoints().details(isbn));
  }
}

class ReadingList {
  final titles = <String>{};
  void save(String isbn) => titles.add(isbn);
}
