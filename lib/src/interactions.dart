part of '../dart_atlas.dart';

const _triggers = {'onPressed', 'onTap', 'onSubmitted', 'onChanged'};
const _lifecycle = {'initState', 'didChangeDependencies', 'dispose'};

extension _Interactions on _Visitor {
  // One site per constructor expression, even for two uses on one source line.
  void interactionSite(InstanceCreationExpression n, String? id, String? name) {
    final bindings = <Row>[];
    for (final a in n.argumentList.arguments) {
      final param = a.correspondingParameter;
      final key = a is NamedExpression ? a.name.label.name : param?.name;
      if (key == null) continue;
      final field = param is FieldFormalParameterElement
          ? g.id(param.field)
          : null;
      final trigger =
          _triggers.contains(key) ||
          (key == 'listener' &&
              (name == 'BlocListener' || name == 'BlocConsumer'));
      if (!trigger && (field == null || param?.type is! FunctionType)) continue;
      bindings.add({
        'name': key,
        'line': line(a),
        if (field != null) 'target': field,
        if (trigger) 'trigger': true,
        'events': callbackEvents(a is NamedExpression ? a.expression : a),
      });
    }
    if (bindings.isNotEmpty || id != null) {
      hint(n, 'site', {
        'type': id,
        'column': r.lineInfo.getLocation(n.offset).columnNumber,
        'bindings': bindings,
      });
    }
  }

  List<Row> callbackEvents(Expression v) {
    if (v is ParenthesizedExpression) return callbackEvents(v.expression);
    if (v is ConditionalExpression) {
      return [
        for (final e in [
          ...callbackEvents(v.thenExpression),
          ...callbackEvents(v.elseExpression),
        ])
          {...e, 'conditional': true},
      ];
    }
    if (v is FunctionExpression) return bodyEvents(v.body);
    if (v is PostfixExpression && v.operator.lexeme == '!')
      return callbackEvents(v.operand);
    final target = v is Identifier || v is PropertyAccess ? reference(v) : null;
    return [
      {
        'kind': v is NullLiteral
            ? 'empty'
            : target == null
            ? 'unknown'
            : 'reference',
        'target': target,
        'line': line(v),
      },
    ];
  }

  List<Row> bodyEvents(FunctionBody body) {
    final collector = _BodyCalls(this);
    body.accept(collector);
    if (collector.events.isEmpty) {
      final empty = body is BlockFunctionBody && body.block.statements.isEmpty;
      return [
        {'kind': empty ? 'empty' : 'unknown', 'line': line(body)},
      ];
    }
    return collector.events;
  }
}

// A nested closure belongs to its own trigger, never to the enclosing call.
class _BodyCalls extends RecursiveAstVisitor<void> {
  final _Visitor source;
  final events = <Row>[];
  _BodyCalls(this.source);
  @override
  void visitFunctionExpression(FunctionExpression n) {}
  @override
  void visitFunctionDeclaration(FunctionDeclaration n) {}
  void add(AstNode n, String? target, bool guarded) {
    if (target == null) return;
    for (AstNode? p = n.parent; p != null && p is! FunctionBody; p = p.parent) {
      if (p is IfStatement ||
          p is ConditionalExpression ||
          p is SwitchStatement ||
          p is BinaryExpression &&
              ['&&', '||', '??'].contains(p.operator.lexeme))
        guarded = true;
    }
    events.add({
      'kind': 'call',
      'target': target,
      'line': source.line(n),
      if (guarded) 'conditional': true,
    });
  }

  @override
  void visitMethodInvocation(MethodInvocation n) {
    final fn = n.methodName;
    final receiver = n.realTarget;
    final explicit =
        fn.name == 'call' &&
        receiver != null &&
        receiver.staticType is FunctionType;
    add(fn, source.reference(explicit ? receiver : fn), n.isNullAware);
    super.visitMethodInvocation(n);
  }

  @override
  void visitFunctionExpressionInvocation(FunctionExpressionInvocation n) {
    add(n, source.reference(n.function), false);
    super.visitFunctionExpressionInvocation(n);
  }
}
