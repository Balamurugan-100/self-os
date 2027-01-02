import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:self_os/api/api_client.dart';
import 'package:self_os/screens/tasks_screen.dart';
import 'package:self_os/theme.dart';

class _FakeApi extends ApiClient {
  @override
  Future<dynamic> get(String path) async => path == '/api/tasks'
      ? [
          {'id': '1', 'title': 'Plan trip', 'project': 'Travel'},
          {
            'id': '2',
            'title': 'File report',
            'notes': 'Budget',
            'completed': true,
          },
        ]
      : [];
}

void main() {
  testWidgets('search includes completed notes and restores Today on close', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 720);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        theme: buildObsidianTheme(),
        home: TasksScreen(
          api: _FakeApi(),
          onUnauthorized: () => fail('Unauthorized'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('File report'), findsNothing);
    await tester.tap(find.byTooltip('Search tasks'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), ' BUDGET ');
    await tester.pump();
    expect(find.text('File report'), findsOneWidget);
    expect(find.text('Plan trip'), findsNothing);
    await tester.enterText(find.byType(TextField), 'travel');
    await tester.pump();
    expect(find.text('Plan trip'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'unknown');
    await tester.pump();
    expect(find.text('No matching tasks'), findsOneWidget);
    await tester.tap(find.byTooltip('Close search'));
    await tester.pumpAndSettle();
    expect(find.text('Today'), findsOneWidget);
    expect(find.text('File report'), findsNothing);
  });

  testWidgets('cancel keeps the task and the running timer', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildObsidianTheme(),
        home: TasksScreen(
          api: _FakeApi(),
          onUnauthorized: () => fail('Unauthorized'),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byTooltip('Delete'));
    await tester.tap(find.byTooltip('Delete'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(find.text('Plan trip'), findsOneWidget);
    await tester.tap(find.byTooltip('Focus'));
    await tester.pump(const Duration(seconds: 1));
    await tester.ensureVisible(find.byTooltip('Discard timer'));
    await tester.tap(find.byTooltip('Discard timer'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(find.text('Pause'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}
