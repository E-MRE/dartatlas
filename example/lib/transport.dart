// Minimal stand-ins for a service registry and an HTTP client. No I/O.
// ignore: constant_identifier_names
enum RequestType { GET }

class Registry {
  final _services = <Type, Object Function()>{};
  T get<T>() => _services[T]!() as T;
  void register<T extends Object>(T Function() factory) {
    _services[T] = factory;
  }
}

final container = Registry();

abstract class BookService {
  void send({required String endpoint});
}

void transport(String path, {required RequestType method}) {}

class OfflineService implements BookService {
  @override
  void send({required String endpoint}) {
    transport(endpoint, method: RequestType.GET);
  }
}

void setup() {
  container.register<BookService>(() => OfflineService());
}

BookService get api => container.get<BookService>();
