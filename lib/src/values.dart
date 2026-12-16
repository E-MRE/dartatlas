part of '../dart_atlas.dart';

/// Separate from call/impact edges. A signed site token pairs arguments
/// with returns even when multiple calls share a line or a declaration.
class _Values {
  final slots = <String, List<Object>>{};
  final links = <(String, String, String, String, int, int)>{};
  int serial = 0;
  final sites = <String, int>{};
  final callbacks = <(String, String, String, String, int)>{};
  final emissions = <(String, String)>{};
  final receivers = <(String, String, String, int)>{};
  final uses = <(String, String, String)>{};
  Row finish(Map<String, Row> nodes) {
    final byField = <(String, String), List<(String, String, int)>>{};
    for (final (field, key, dest, owner, line) in callbacks) {
      (byField[(field, key)] ??= []).add((dest, owner, line));
    }
    for (final (field, key, source) in uses) {
      for (final (dest, site, at)
          in byField[(field, key)] ?? const <(String, String, int)>[]) {
        links.add((source, dest, 'callback', site, at, 0));
      }
    }
    final subscribers = <String, List<(String, String, int)>>{};
    for (final (bloc, slot, owner, line) in receivers) {
      (subscribers[bloc] ??= []).add((slot, owner, line));
    }
    for (final (bloc, src) in emissions) {
      for (final (slot, owner, line)
          in subscribers[bloc] ?? const <(String, String, int)>[]) {
        links.add((src, slot, 'state', owner, line, 0));
      }
    }
    final ids = <String, int>{};
    final points = <List<Object>>[];
    int index(String key) => ids.putIfAbsent(key, () {
      points.add(slots[key]!);
      return points.length - 1;
    });
    final edges = <List<Object>>[];
    for (final (a, b, k, owner, line, token) in links) {
      if (!slots.containsKey(a) ||
          !slots.containsKey(b) ||
          !nodes.containsKey(owner) ||
          a == b) {
        continue;
      }
      edges.add([index(a), index(b), k, owner, line, if (token != 0) token]);
    }
    return {'points': points, 'links': edges};
  }
}

extension _ValueVisitor on _Visitor {
  _Values get values => g.values;
  String site(AstNode n) => '$file@${n.offset}:${n.end}';
  int frame(AstNode n) =>
      values.sites.putIfAbsent(site(n), () => ++values.serial);
  String point(String key, String label, String kind, AstNode n) {
    values.slots[key] = [owner, label, kind, line(n)];
    return key;
  }

  void link(String? a, String? b, String kind, AstNode at, [int token = 0]) {
    if (a != null && b != null && a != b) {
      values.links.add((a, b, kind, owner, line(at), token));
    }
  }

  String? symbol(Element? e) {
    if (e is PropertyAccessorElement) {
      if (!e.isOriginVariable) {
        return g.id(e) == null ? null : 'return:${g.id(e)}';
      }
      e = e.variable;
    }
    if (e is! VariableElement) return null;
    final id = g.id(e);
    return versions[id] ?? id;
  }

  void signature(AstNode n, Element e) {
    if (e is VariableElement) {
      point(owner, e.displayName, e is FieldElement ? 'field' : 'variable', n);
    }
    if (e is! ExecutableElement) return;
    if (e.returnType is! VoidType) {
      point('return:$owner', _displayName(e), 'return', n);
    }
    for (final p in e.formalParameters) {
      final id = g.id(p);
      if (id == null) continue;
      point(id, p.displayName, 'parameter', n);
      values.slots[id]![3] = r.lineInfo
          .getLocation(p.firstFragment.offset)
          .lineNumber;
      if (p is FieldFormalParameterElement) link(id, g.id(p.field), 'store', n);
    }
    if (e is! MethodElement || e.isAbstract || e.isStatic) return;
    final cls = e.enclosingElement;
    if (cls is! InterfaceElement) return;
    for (final t in cls.allSupertypes) {
      final base = t.element.getMethod(e.displayName);
      if (base == null || !base.isAbstract || g.id(base) == null) continue;
      final actual = e.formalParameters;
      for (final (i, p) in base.formalParameters.indexed) {
        final dest = p.isNamed
            ? actual.where((v) => v.isNamed && v.name == p.name).firstOrNull
            : i < actual.length
            ? actual[i]
            : null;
        link(g.id(p), g.id(dest), 'implementation', n);
      }
      link('return:$owner', 'return:${g.id(base)}', 'implementation', n);
    }
  }

  void local(VariableDeclaration n, LocalVariableElement e) {
    final id = g.id(e);
    if (id == null) return;
    point(id, e.displayName, 'local', n);
    feed(n.initializer, id, 'assign');
  }

  // A straight-line write replaces the previous local definition.
  // Conditional writes are conservative joins rather than kills.
  (String, String)? assignment(AssignmentExpression n) {
    final left = n.leftHandSide;
    // Assignment targets may only have a write element, not a read element.
    final write = n.writeElement;
    final id =
        g.id(
          write is PropertyAccessorElement && write.isOriginVariable
              ? write.variable
              : write,
        ) ??
        reference(left);
    if (id == null) return null;
    final plain = n.operator.lexeme == '=';
    if (left is SimpleIdentifier &&
        (left.element is LocalVariableElement ||
            left.element is FormalParameterElement)) {
      final previous = versions[id] ?? id;
      final direct =
          n.parent is ExpressionStatement &&
          n.parent?.parent?.parent is BlockFunctionBody;
      if (direct) {
        final next = point('write:${site(n)}', left.name, 'local', n);
        if (!plain) link(previous, next, 'transform', n);
        feed(n.rightHandSide, next, plain ? 'assign' : 'transform');
        return (id, next);
      }
      feed(n.rightHandSide, previous, 'merge');
    } else {
      feed(n.rightHandSide, id, plain ? 'store' : 'transform');
    }
    return null;
  }

  void result(Expression? v) {
    if (v == null) return;
    final body = v.thisOrAncestorOfType<FunctionBody>();
    if (body?.parent is FunctionExpression &&
        body!.parent!.parent is! FunctionDeclaration) {
      return;
    }
    feed(v, 'return:$owner', 'return');
  }

  void feed(Expression? v, String? to, String kind, [int token = 0]) {
    if (v == null || to == null) return;
    link(value(v), to, kind, v, token);
  }

  bool schemaKey(String name) => RegExp(r'^[a-zA-Z_]\w{0,63}$').hasMatch(name);
  bool isCodec(String suffix) =>
      (g.nodes[owner]?['name'] as String? ?? '').toLowerCase().endsWith(suffix);

  String? value(Expression v) {
    if (v is ParenthesizedExpression) return value(v.expression);
    if (v is AwaitExpression) return value(v.expression);
    if (v is AsExpression) return value(v.expression);
    if (v is PostfixExpression && v.operator.lexeme == '!') {
      return value(v.operand);
    }
    if (v is SimpleIdentifier) return symbol(v.element);
    if (v is ThisExpression &&
        g.nodes[g.nodes[owner]?['parent']]?['kind'] == 'extension') {
      return point('receiver:$owner', 'this', 'parameter', v);
    }
    final key = site(v);
    if (v is PrefixedIdentifier || v is PropertyAccess) {
      final prop = v is PrefixedIdentifier
          ? v.identifier
          : (v as PropertyAccess).propertyName;
      final receiver = v is PrefixedIdentifier
          ? v.prefix
          : (v as PropertyAccess).realTarget;
      final field = symbol(prop.element);
      final source = value(receiver);
      if (source == null) return field;
      final label = receiver is SimpleIdentifier
          ? '${receiver.name}.${prop.name}'
          : prop.name;
      final part = point('read:$key', label, 'property', v);
      link(source, part, 'property', v);
      link(field, part, 'read', v);
      return part;
    }
    if (v is InstanceCreationExpression) {
      final name = v.staticType?.element?.name;
      if (name == null) return null;
      final slot = point('new:$key', name, 'object', v);
      final ctor = v.constructorName.element;
      if (ctor != null && ctor.isFactory) {
        link('return:${g.id(ctor)}', slot, 'result', v, -frame(v));
      }
      return slot;
    }
    if (v is MethodInvocation || v is FunctionExpressionInvocation) {
      final fn = v is MethodInvocation ? v.methodName.element : null;
      final name = v is MethodInvocation ? v.methodName.name : 'call';
      final id = g.id(fn);
      final dest = point('call:$key', name, 'call', v);
      if (id != null &&
          fn is ExecutableElement &&
          fn is! PropertyAccessorElement) {
        link('return:$id', dest, 'result', v, -frame(v));
        // Only a consumed receiver has a slot. Keep the call frame when
        // following an extension from the receiver to its returned element.
        if (v is MethodInvocation &&
            fn.enclosingElement is ExtensionElement &&
            !fn.isStatic) {
          feed(v.realTarget, 'receiver:$id', 'argument', frame(v));
        }
      } else if (v is MethodInvocation && v.realTarget != null) {
        feed(v.realTarget, dest, 'external');
      }
      return dest;
    }
    if (v is ConditionalExpression) {
      final dest = point('merge:$key', '?:', 'condition', v);
      feed(v.thenExpression, dest, 'condition');
      feed(v.elseExpression, dest, 'condition');
      return dest;
    }
    if (v is BinaryExpression) {
      final op = v.operator.lexeme;
      final dest = point('op:$key', op, 'operation', v);
      feed(v.leftOperand, dest, 'transform');
      feed(v.rightOperand, dest, op == '??' ? 'condition' : 'transform');
      return dest;
    }
    if (v is StringInterpolation) {
      final dest = point('string:$key', 'String', 'operation', v);
      for (final e in v.elements.whereType<InterpolationExpression>()) {
        feed(e.expression, dest, 'interpolate');
      }
      return dest;
    }
    if (v is IndexExpression) {
      final index = v.index;
      final schema =
          index is SimpleStringLiteral &&
          isCodec('fromjson') &&
          schemaKey(index.value);
      final dest = point(
        'index:$key',
        schema ? index.value : '[]',
        schema ? 'json' : 'property',
        v,
      );
      feed(v.realTarget, dest, 'property');
      return dest;
    }
    if (v is ListLiteral || v is SetOrMapLiteral) {
      final elements = v is ListLiteral
          ? v.elements
          : (v as SetOrMapLiteral).elements;
      final dest = point(
        'collection:$key',
        v is ListLiteral ? 'List' : '{}',
        'collection',
        v,
      );
      for (final item in elements) {
        if (item is Expression) feed(item, dest, 'pack');
        if (item is MapLiteralEntry) {
          final src = value(item.value);
          final k = item.key;
          final label = k is SimpleStringLiteral ? k.value : null;
          // Only expose schema keys in serializers, never arbitrary literal data.
          if (isCodec('tojson') &&
              label != null &&
              schemaKey(label) &&
              src != null) {
            final slot = point('json:${site(item)}', label, 'json', item);
            link(src, slot, 'serialize', item);
            link(slot, dest, 'pack', item);
          } else {
            link(src, dest, 'pack', item);
          }
        }
      }
      return dest;
    }
    return null;
  }

  void arguments(ArgumentList list) {
    final call = list.parent;
    if (call is! InstanceCreationExpression &&
        call is! MethodInvocation &&
        call is! FunctionExpressionInvocation) {
      return;
    }
    final creation = call is InstanceCreationExpression;
    final args = list.arguments;
    final endpoint = args
        .whereType<NamedArgument>()
        .where((a) => a.name.lexeme == 'endpoint')
        .firstOrNull;
    String? field;
    if (call is MethodInvocation) {
      field = call.methodName.name == 'call'
          ? reference(call.realTarget)
          : symbol(call.methodName.element);
    } else if (call is FunctionExpressionInvocation) {
      field = reference(call.function);
    }
    for (final (i, arg) in args.indexed) {
      final v = arg.argumentExpression;
      final p = arg.correspondingParameter;
      final target = g.id(p);
      final label = arg is NamedArgument ? arg.name.lexeme : '$i';
      final handler = switch (v) {
        FunctionExpression() => v.declaredFragment?.element,
        Identifier() => v.element,
        PropertyAccess() => v.propertyName.element,
        _ => null,
      };
      if (p is FieldFormalParameterElement &&
          handler is ExecutableElement &&
          handler is! PropertyAccessorElement) {
        final key = g.id(p.field);
        if (key != null) {
          for (final (j, a) in handler.formalParameters.indexed) {
            final dest = g.id(a);
            if (dest == null) continue;
            if (v is FunctionExpression) {
              point(dest, a.displayName, 'callback', v);
            }
            values.callbacks.add((
              key,
              a.isNamed ? a.displayName : '$j',
              dest,
              owner,
              line(v),
            ));
          }
        }
      }
      if (g.flutter &&
          call is InstanceCreationExpression &&
          handler is ExecutableElement &&
          (label == 'builder' || label == 'listener')) {
        final type = call.staticType;
        final params = handler.formalParameters;
        if (type is InterfaceType &&
            const {
              'BlocBuilder',
              'BlocListener',
              'BlocConsumer',
            }.contains(type.element.name) &&
            type.typeArguments.isNotEmpty &&
            params.length == 2) {
          final bloc = g.id(type.typeArguments.first.element);
          final dest = g.id(params.last);
          if (bloc != null && dest != null) {
            if (v is FunctionExpression) {
              point(dest, params.last.displayName, 'state', v);
            }
            values.receivers.add((bloc, dest, owner, line(v)));
          }
        }
      }
      final source = value(v);
      if (source == null) continue;
      if (g.flutter &&
          call is MethodInvocation &&
          call.methodName.name == 'emit' &&
          args.length == 1) {
        final bloc = call.realTarget == null
            ? (g.nodes[owner]?['parent'] as String?)
            : g.id(call.realTarget?.staticType?.element);
        if (bloc != null) {
          final out = point('emit:${site(call)}', 'emit', 'sink', call);
          link(source, out, 'write', arg);
          values.emissions.add((bloc, out));
        }
      }
      if (g.flutter &&
          call is InstanceCreationExpression &&
          i == 0 &&
          call.staticType?.element?.name == 'Text') {
        link(
          source,
          point('display:${site(call)}', 'Text', 'sink', call),
          'display',
          arg,
        );
      }
      if (field != null) {
        final slot = point(
          'pass:${site(v)}',
          '${fieldName(call)} · ${i + 1}',
          'callback',
          arg,
        );
        link(source, slot, 'argument', arg);
        values.uses.add((field, label, slot));
        continue;
      }
      if (endpoint != null &&
          ['body', 'data', 'queryParameters', 'endpoint'].contains(label)) {
        final request = point('api:${site(v)}', label, 'api', v);
        values.slots[request]!.add(line(endpoint));
        link(source, request, 'request', arg);
      }
      if (target != null) {
        link(source, target, 'argument', arg, frame(call!));
        if (creation && p is FieldFormalParameterElement) {
          link(target, value(call), 'pack', arg, -frame(call));
        }
      } else if (call is MethodInvocation &&
          call.realTarget != null &&
          [
            'add',
            'addAll',
            'sink',
            'send',
            'put',
            'write',
          ].contains(call.methodName.name)) {
        final sink = point(
          'sink:${site(call)}',
          call.methodName.name,
          'sink',
          call,
        );
        link(source, sink, 'write', arg);
        link(sink, value(call.realTarget!), 'mutation', call);
      }
    }
  }

  String fieldName(AstNode? call) {
    if (call is MethodInvocation) return call.methodName.name;
    if (call is FunctionExpressionInvocation) {
      final fn = call.function;
      if (fn is PrefixedIdentifier) return fn.identifier.name;
      if (fn is SimpleIdentifier) return fn.name;
      if (fn is PropertyAccess) return fn.propertyName.name;
    }
    return 'callback';
  }
}
