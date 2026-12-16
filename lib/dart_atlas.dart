import 'dart:convert';
import 'dart:io';
import 'package:analyzer/dart/analysis/analysis_context_collection.dart';
import 'package:analyzer/dart/analysis/results.dart';
import 'package:analyzer/dart/ast/ast.dart';
import 'package:analyzer/dart/ast/visitor.dart';
import 'package:analyzer/dart/element/element.dart';
import 'package:analyzer/dart/element/type.dart'
    show FunctionType, InterfaceType, VoidType;
import 'package:path/path.dart' as p;

part 'src/flutter_hints.dart';
part 'src/traces.dart';
part 'src/values.dart';
part 'src/interactions.dart';

typedef Row = Map<String, dynamic>;

String _displayName(Element e) => e is ConstructorElement && e.name == 'new'
    ? (e.enclosingElement.name ?? e.displayName)
    : e.displayName;

/// A snapshot contains project-relative paths and identifiers, never source text.
Future<Row> scan(
  Directory project, {
  bool tests = true,
  bool flutter = false,
}) async {
  final root = project.resolveSymbolicLinksSync();
  if (!File(p.join(root, 'pubspec.yaml')).existsSync()) {
    throw FormatException('Expected a Dart package with pubspec.yaml');
  }
  final dirs = ['lib', 'bin', if (tests) 'test']
      .map((d) => Directory(p.join(root, d)))
      .where((d) => d.existsSync() && !FileSystemEntity.isLinkSync(d.path));
  final paths = [
    for (final dir in dirs)
      ...dir
          .listSync(recursive: true, followLinks: false)
          .whereType<File>()
          .map((f) => f.path)
          .where((f) => f.endsWith('.dart')),
  ]..sort();
  if (paths.isEmpty) {
    throw FormatException('No Dart sources found in lib, bin or test');
  }
  final graph = _Graph(root, flutter);
  final contexts = AnalysisContextCollection(includedPaths: [root]);
  try {
    for (final path in paths) {
      final file = graph.rel(path);
      final result = await contexts
          .contextFor(path)
          .currentSession
          .getResolvedUnit(path);
      if (result is! ResolvedUnitResult) {
        throw StateError('Cannot resolve $file');
      }
      final errors = result.diagnostics
          .where((d) => d.severity.name == 'error')
          .length;
      graph.nodes[file] = {
        'id': file,
        'kind': 'file',
        'file': file,
        'name': p.basename(path),
        'line': 1,
        'errors': errors,
        'lines': result.lineInfo.lineCount,
      };
      if (errors == 0) result.unit.accept(_Visitor(graph, file, result));
    }
  } finally {
    await contexts.dispose();
  }
  return {
    'schema': 'dart_atlas/1',
    'values': graph.values.finish(graph.nodes),
    if (flutter) 'flutterHints': graph.hints,
    'nodes': graph.nodes.values.toList(),
    'edges': graph.edges
        .where((e) => graph.nodes.containsKey(e['to']))
        .toList(),
  };
}

class _Graph {
  final String root;
  final nodes = <String, Row>{};
  final edges = <Row>[];
  final bool flutter;
  final values = _Values();
  final hints = <Row>[];
  _Graph(this.root, this.flutter);
  String rel(String s) => p.posix.joinAll(p.split(p.relative(s, from: root)));
  String? id(Element? e) {
    if (e == null) return null;
    final f = e.baseElement.firstFragment;
    final path = f.libraryFragment?.source.fullName;
    if (path == null || !p.isWithin(root, path)) return null;
    return '${rel(path)}#${f.offset}:${e.kind.name}';
  }
}

class _Visitor extends RecursiveAstVisitor<void> {
  final _Graph g;
  final versions = <String, String>{};
  final String file;
  final ResolvedUnitResult r;
  String owner;
  _Visitor(this.g, this.file, this.r) : owner = file;
  int line(AstNode n) => r.lineInfo.getLocation(n.offset).lineNumber;
  void edge(AstNode n, String kind, String? to) {
    if (to != null) {
      g.edges.add({'from': owner, 'kind': kind, 'to': to, 'line': line(n)});
    }
  }

  void scope(AstNode n, Element? e, String kind, void Function() body) {
    final id = g.id(e);
    if (id == null) {
      body();
      return;
    }
    g.nodes[id] = {
      'id': id,
      'file': file,
      'line': line(n),
      'kind': kind,
      'name': _displayName(e!),
      'parent': owner,
      if (e is ClassElement &&
          e.allSupertypes.any(
            (t) =>
                t.element.name == 'Widget' &&
                t.element.library.uri.toString().startsWith('package:flutter/'),
          ))
        'uiKind': 'widget',
      if (e is ClassElement &&
          e.allSupertypes.any(
            (t) =>
                t.element.name == 'State' &&
                t.element.library.uri.toString().startsWith('package:flutter/'),
          ))
        'uiKind': 'state',
      if (e is VariableElement) 'type': e.type.getDisplayString(),
      if (e is ExecutableElement) ...{
        'returns': e.returnType.getDisplayString(),
        'parameters': [
          for (final a in e.formalParameters)
            {'name': a.name, 'type': a.type.getDisplayString()},
        ],
      },
    };
    final prev = owner;
    owner = id;
    signature(n, e);
    if (n is VariableDeclaration) feed(n.initializer, id, 'assign');
    if (e is InterfaceElement) {
      edge(n, 'extends', g.id(e.supertype?.element));
      for (final i in e.interfaces) {
        edge(n, 'implements', g.id(i.element));
      }
      for (final m in e.mixins) {
        edge(n, 'with', g.id(m.element));
      }
    }
    if (g.flutter) {
      if (n is MethodDeclaration && n.body is! EmptyFunctionBody) {
        final events = bodyEvents(n.body);
        if (_lifecycle.contains(e.displayName) ||
            events.any(
              (event) => event['target'] != null || event['kind'] == 'empty',
            )) {
          hint(n, 'handler', {
            'events': events,
            if (_lifecycle.contains(e.displayName)) 'lifecycle': true,
          });
        }
      }
      if (n is VariableDeclaration) capturePath(n.initializer);
      if (n is MethodDeclaration && n.body is ExpressionFunctionBody) {
        capturePath((n.body as ExpressionFunctionBody).expression);
      }
    }
    body();
    owner = prev;
  }

  @override
  void visitClassDeclaration(ClassDeclaration n) => scope(
    n,
    n.declaredFragment?.element,
    'class',
    () => super.visitClassDeclaration(n),
  );
  @override
  void visitEnumDeclaration(EnumDeclaration n) => scope(
    n,
    n.declaredFragment?.element,
    'enum',
    () => super.visitEnumDeclaration(n),
  );
  @override
  void visitMixinDeclaration(MixinDeclaration n) => scope(
    n,
    n.declaredFragment?.element,
    'mixin',
    () => super.visitMixinDeclaration(n),
  );
  @override
  void visitExtensionDeclaration(ExtensionDeclaration n) => scope(
    n,
    n.declaredFragment?.element,
    'extension',
    () => super.visitExtensionDeclaration(n),
  );
  @override
  void visitMethodDeclaration(MethodDeclaration n) => scope(
    n,
    n.declaredFragment?.element,
    n.isGetter
        ? 'getter'
        : n.isSetter
        ? 'setter'
        : 'method',
    () => super.visitMethodDeclaration(n),
  );
  @override
  void visitConstructorDeclaration(ConstructorDeclaration n) => scope(
    n,
    n.declaredFragment?.element,
    'constructor',
    () => super.visitConstructorDeclaration(n),
  );
  @override
  void visitFunctionDeclaration(FunctionDeclaration n) => scope(
    n,
    n.declaredFragment?.element,
    'function',
    () => super.visitFunctionDeclaration(n),
  );
  @override
  void visitVariableDeclaration(VariableDeclaration n) {
    final e = n.declaredFragment?.element;
    if (e is LocalVariableElement) {
      local(n, e);
      final node = g.nodes[owner]!;
      (node['locals'] ??= <Row>[]).add({
        'name': n.name.lexeme,
        'type': e.type.getDisplayString(),
        'line': line(n),
      });
      super.visitVariableDeclaration(n);
    } else {
      scope(
        n,
        e,
        e is FieldElement ? 'field' : 'variable',
        () => super.visitVariableDeclaration(n),
      );
    }
  }

  @override
  void visitConstructorFieldInitializer(ConstructorFieldInitializer n) {
    feed(n.expression, reference(n.fieldName), 'store');
    if (g.flutter) fallback(n);
    super.visitConstructorFieldInitializer(n);
  }

  @override
  void visitForEachPartsWithDeclaration(ForEachPartsWithDeclaration n) {
    final variable = n.loopVariable.declaredFragment?.element;
    final id = g.id(variable);
    if (id != null && variable != null) {
      point(id, variable.displayName, 'local', n.loopVariable);
      feed(n.iterable, id, 'element');
    }
    super.visitForEachPartsWithDeclaration(n);
  }

  // Generic lookups and builders depend on a type without calling it.
  @override
  void visitNamedType(NamedType n) {
    if (n.parent is TypeArgumentList) {
      edge(n, 'typeArgument', g.id(n.element));
    }
    super.visitNamedType(n);
  }

  @override
  void visitArgumentList(ArgumentList n) {
    arguments(n);
    super.visitArgumentList(n);
  }

  @override
  void visitReturnStatement(ReturnStatement n) {
    result(n.expression);
    super.visitReturnStatement(n);
  }

  @override
  void visitExpressionFunctionBody(ExpressionFunctionBody n) {
    result(n.expression);
    super.visitExpressionFunctionBody(n);
  }

  @override
  void visitAssignmentExpression(AssignmentExpression n) {
    final update = assignment(n);
    super.visitAssignmentExpression(n);
    if (update != null) versions[update.$1] = update.$2;
  }

  @override
  void visitMethodInvocation(MethodInvocation n) {
    if (g.flutter) invocation(n);
    final target = n.methodName.element;
    if (target is ExecutableElement && target is! PropertyAccessorElement) {
      edge(n.methodName, 'calls', g.id(target));
    }
    super.visitMethodInvocation(n);
  }

  @override
  void visitInstanceCreationExpression(InstanceCreationExpression n) {
    if (g.flutter) creation(n);
    final e = n.constructorName.element;
    edge(
      n,
      'creates',
      g.id(e != null && e.isOriginImplicitDefault ? e.enclosingElement : e),
    );
    super.visitInstanceCreationExpression(n);
  }

  @override
  void visitBinaryExpression(BinaryExpression n) {
    edge(n, 'calls', g.id(n.element));
    super.visitBinaryExpression(n);
  }

  @override
  void visitSuperConstructorInvocation(SuperConstructorInvocation n) {
    edge(n, 'calls', g.id(n.element));
    super.visitSuperConstructorInvocation(n);
  }

  @override
  void visitRedirectingConstructorInvocation(
    RedirectingConstructorInvocation n,
  ) {
    edge(n, 'calls', g.id(n.element));
    super.visitRedirectingConstructorInvocation(n);
  }

  void access(AstNode n, Element? e) {
    if (e is PropertyAccessorElement) {
      edge(
        n,
        e is SetterElement ? 'writes' : 'reads',
        g.id(e.isOriginVariable ? e.variable : e),
      );
    }
  }

  @override
  void visitSimpleIdentifier(SimpleIdentifier n) {
    AstNode target = n;
    final parent = n.parent;
    // Preserve callback dependencies without claiming that the callback ran.
    if ((n.element is MethodElement ||
            n.element is TopLevelFunctionElement ||
            n.element is LocalFunctionElement) &&
        !n.inDeclarationContext() &&
        !(parent is MethodInvocation && parent.methodName == n) &&
        parent is! CommentReference &&
        parent is! Combinator) {
      edge(n, 'references', g.id(n.element));
    }
    if (parent is PropertyAccess && parent.propertyName == n ||
        parent is PrefixedIdentifier && parent.identifier == n) {
      target = parent!;
    }
    final op = target.parent;
    if (op is AssignmentExpression && op.leftHandSide == target ||
        op is PostfixExpression && op.writeElement != null ||
        op is PrefixExpression && op.writeElement != null) {
      final assignment = op as CompoundAssignmentExpression;
      access(n, assignment.readElement);
      access(n, assignment.writeElement);
    } else {
      access(n, n.element);
    }
    super.visitSimpleIdentifier(n);
  }

  @override
  void visitImportDirective(ImportDirective n) {
    final path =
        n.libraryImport?.importedLibrary?.firstFragment.source.fullName;
    if (path != null && p.isWithin(g.root, path)) {
      edge(n, 'imports', g.rel(path));
    }
    super.visitImportDirective(n);
  }
}

/// Returns each potential consumer and its next edge toward the target.
List<Row> impact(Row graph, String target) {
  final nodes = {for (final n in graph['nodes']) n['id'] as String: n as Row};
  if (!nodes.containsKey(target)) {
    final hits = nodes.values.where((n) {
      final parent = nodes[n['parent']];
      if (n['kind'] == 'constructor') {
        return "${n['name']}()" == target ||
            (n['name'] != parent?['name'] && n['name'] == target) ||
            "${parent?['name']}.${n['name']}" == target;
      }
      return n['name'] == target ||
          (parent != null && "${parent['name']}.${n['name']}" == target);
    }).toList();
    if (hits.isEmpty) throw FormatException('Unknown node: $target');
    if (hits.length > 1) {
      throw FormatException(
        'Ambiguous symbol: $target. Use a snapshot ID: ${hits.map((n) => n["id"]).join(", ")}',
      );
    }
    target = hits.single['id'];
  }
  final incoming = <String, List<Row>>{};
  for (final edge in graph['edges']) {
    (incoming[edge['to']] ??= []).add(edge);
  }
  final queue = [target];
  final seen = {target};
  final children = <String, List<String>>{};
  for (final n in nodes.values) {
    final parent = n['parent'];
    if (parent is String && nodes[parent]?['kind'] != 'file') {
      (children[parent] ??= []).add(n['id']);
    }
  }
  for (var i = 0; i < queue.length; i++) {
    for (final child in children[queue[i]] ?? const <String>[]) {
      if (seen.add(child)) queue.add(child);
    }
  }
  final result = <Row>[];
  for (var i = 0; i < queue.length; i++) {
    final current = queue[i];
    for (final e in incoming[current] ?? <Row>[]) {
      final from = e['from'] as String;
      if (!seen.add(from)) continue;
      queue.add(from);
      result.add({'node': nodes[from], 'via': e});
    }
  }
  return result;
}

String encode(Object data) => jsonEncode(data);

/// Minimal scan input for the Floorplan builder. No inferred web routes.
Row floorplan(Row graph) {
  final files = <String, Row>{};
  for (final n in graph['nodes']) {
    if (n['kind'] == 'file') {
      files[n['file']] = {
        'path': n['file'],
        'repo': '.',
        'lang': 'Dart',
        'category': 'code',
        'loc': n['lines'],
        'symbols': <Row>[],
      };
    }
  }
  for (final n in graph['nodes']) {
    if (n['kind'] != 'file') {
      files[n['file']]!['symbols'].add({
        'name': n['name'],
        'line': n['line'],
        'kind': n['kind'],
      });
    }
  }
  return {
    'files': files.values.toList(),
    'edges': [
      for (final e in graph['edges'])
        if (e['kind'] == 'imports') {'from': e['from'], 'to': e['to']},
    ],
    'rootName': 'DartAtlas',
    'repos': [
      {'path': '.', 'name': 'DartAtlas'},
    ],
    'routes': [],
    'http': [],
    'externals': [],
    'extEdges': [],
    'hosts': [],
  };
}
