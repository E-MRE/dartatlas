part of '../dart_atlas.dart';

/// Additional source evidence, kept separate from analyzer-resolved edges.
extension _FlutterHints on _Visitor {
  void hint(AstNode n, String kind, Row data) {
    g.hints.add({
      'kind': kind,
      'owner': owner,
      'line': line(n),
      'file': file,
      ...data,
    });
  }

  String? reference(Expression? v) {
    final e = switch (v) {
      SimpleIdentifier() => v.element,
      PropertyAccess() => v.propertyName.element,
      PrefixedIdentifier() => v.identifier.element,
      MethodInvocation() => v.methodName.element,
      _ => null,
    };
    return g.id(
      e is PropertyAccessorElement && e.isOriginVariable ? e.variable : e,
    );
  }

  String? pathOf(Expression? v) {
    final value = switch (v) {
      StringInterpolation() =>
        v.elements
            .map(
              (i) => i is InterpolationString
                  ? i.value
                  : '{${(i as InterpolationExpression).expression is SimpleIdentifier ? i.expression.toSource() : "param"}}',
            )
            .join(),
      StringLiteral() => v.stringValue,
      _ => null,
    };
    if (value == null ||
        !value.contains('/') ||
        value.contains('//') ||
        !RegExp(r'^/?[a-zA-Z0-9_./{}-]+$').hasMatch(value)) {
      return null;
    }
    return value.startsWith('/') ? value : '/$value';
  }

  void capturePath(Expression? v) {
    if (v == null ||
        !(g.nodes[g.nodes[owner]?['parent']]?['name'] as String? ?? '')
            .endsWith('Endpoints')) {
      return;
    }
    final path = pathOf(v);
    if (path != null) hint(v, 'path', {'value': path});
  }

  void fallback(ConstructorFieldInitializer n) {
    final v = n.expression;
    if (v is! BinaryExpression ||
        v.operator.lexeme != '??' ||
        v.leftOperand is! SimpleIdentifier) {
      return;
    }
    final rhs = v.rightOperand;
    hint(n, 'default', {
      'field': n.fieldName.name,
      'param': (v.leftOperand as SimpleIdentifier).name,
      'implementation': g.id(rhs.staticType?.element),
      'getter': reference(rhs),
    });
  }

  void creation(InstanceCreationExpression n) {
    final type = n.staticType?.element;
    final args = {
      for (final a in n.argumentList.arguments.whereType<NamedArgument>())
        a.name.lexeme: a.argumentExpression,
    };
    final id = g.id(type);
    interactionSite(n, id, type?.name);
    if (id != null) {
      hint(n, 'creation', {'type': id, 'args': args.keys.toList()});
    }
    if (type?.name == 'AutoRoute') {
      final page = args['page'];
      final route = page is PrefixedIdentifier
          ? page.prefix.element
          : page is PropertyAccess
          ? page.target?.staticType?.element
          : null;
      final path = pathOf(args['path']);
      if (path != null && route != null) {
        hint(n, 'route', {'type': g.id(route), 'value': path});
      }
    }
  }

  void invocation(MethodInvocation n) {
    final name = n.methodName.name;
    final args = n.argumentList.arguments;
    final target = n.realTarget;
    final fn = g.id(n.methodName.element);
    if (fn != null && target != null) {
      final field = switch (target) {
        SimpleIdentifier() => target.name,
        PropertyAccess() => target.propertyName.name,
        _ => null,
      };
      if (field != null) hint(n, 'receiver', {'target': fn, 'field': field});
    }
    final types = n.typeArguments?.arguments;
    if (types != null && types.length == 1) {
      final type = g.id(types.first.type?.element);
      if (type != null && name == 'get') hint(n, 'lookup', {'type': type});
      if (type != null && name.startsWith('register') && args.isNotEmpty) {
        final first = args.first;
        final body = first is FunctionExpression ? first.body : null;
        final impl = body is ExpressionFunctionBody
            ? g.id(body.expression.staticType?.element)
            : null;
        hint(n, 'registration', {'type': type, 'implementation': impl});
      }
    }
    for (final a in args.whereType<NamedArgument>()) {
      final v = a.argumentExpression;
      if (a.name.lexeme == 'endpoint' && fn != null) {
        hint(a, 'endpoint', {
          'target': fn,
          'path': reference(v),
          'value': pathOf(v),
          'receiver': target is SimpleIdentifier ? target.name : null,
        });
      }
      if (a.name.lexeme == 'method' &&
          RegExp(
            r'^RequestType\.(GET|POST|DELETE|PUT|PATCH|HEAD)$',
          ).hasMatch(v.toSource())) {
        hint(a, 'verb', {'value': v.toSource().split('.').last});
      }
    }
  }
}
