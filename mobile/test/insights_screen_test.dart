import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:self_os/api/api_client.dart';
import 'package:self_os/screens/insights_screen.dart';
import 'package:self_os/theme.dart';

class _FakeInsightsApi extends ApiClient {
  String? lastPostPath;
  String? lastPatchPath;
  bool taskCompleted = false;
  bool habitDone = false;

  @override
  Future<dynamic> get(String path) async {
    return {
      'summary': {
        'dayScore': taskCompleted && habitDone ? 100 : 62,
        'completedTasksToday': taskCompleted ? 1 : 0,
        'focusTargetMinutes': 120,
        'habitStreakDays': 4,
        'breakdown': {'habits': habitDone ? 100 : 0, 'tasks': taskCompleted ? 100 : 0, 'focus': 50},
      },
      'insights': [
        {
          'id': 'overdue',
          'tone': 'danger',
          'title': '1 overdue task',
          'detail': 'Top priority: Ship release',
          'href': '/tasks',
          'actionLabel': 'Triage',
        },
      ],
      'tasks': {
        'openCount': taskCompleted ? 0 : 1,
        'dueTodayCount': taskCompleted ? 0 : 1,
        'overdueCount': 0,
        'topDue': taskCompleted
            ? []
            : [
                {'id': 't1', 'title': 'Ship release', 'priority': 'high', 'due': '2027-01-02', 'overdue': false},
              ],
      },
      'focus': {
        'todayMinutes': 60,
        'weekMinutes': 240,
        'dailyTrend': [
          {'date': '2026-12-27', 'label': 'Sun', 'minutes': 30},
          {'date': '2027-01-02', 'label': 'Today', 'minutes': 60},
        ],
        'recentSessions': [
          {'id': 's1', 'title': 'Deep work', 'durationMinutes': 60, 'category': 'work'},
        ],
      },
      'habits': {
        'total': 1,
        'doneToday': habitDone ? 1 : 0,
        'items': [
          {
            'id': 'h1',
            'name': 'Read 20 pages',
            'category': 'Mind',
            'doneToday': habitDone,
            'streak': habitDone ? 5 : 4,
            'weekDots': [true, true, true, true, false, false, habitDone],
          },
        ],
      },
      'goals': {'total': 1, 'achieved': 0, 'now': []},
      'learning': {'topics': 2, 'totalBlocks': 10, 'learnedBlocks': 5, 'inProgressBlocks': 2},
      'finance': {
        'totalAssets': 50000,
        'cardsDue': 2000,
        'netWorth': 48000,
        'monthlyRecurring': 10000,
        'monthIncome': 80000,
        'monthExpense': 20000,
        'todayExpense': 250,
        'upcomingRecurring': [
          {'id': 'r1', 'name': 'Internet', 'category': 'Bills', 'amount': 999, 'dueDay': 4, 'daysUntil': 2},
        ],
        'topCategories': [
          {'category': 'Food', 'amount': 5000, 'pct': 25},
        ],
      },
    };
  }

  @override
  Future<dynamic> patch(String path, Map<String, dynamic> body) async {
    lastPatchPath = path;
    if (body['completed'] == true) taskCompleted = true;
    return {'ok': true};
  }

  @override
  Future<dynamic> post(String path, Map<String, dynamic> body) async {
    lastPostPath = path;
    habitDone = !habitDone;
    return {'ok': true};
  }
}

void main() {
  testWidgets('InsightsScreen renders day score, nudges, and supports inline task/habit completion', (tester) async {
    final api = _FakeInsightsApi();
    await tester.pumpWidget(
      MaterialApp(
        theme: buildObsidianTheme(),
        home: InsightsScreen(
          api: api,
          onJumpTab: (_) {},
          onOpenGoals: () {},
          onOpenLearning: () {},
          onUnauthorized: () => fail('Unauthorized'),
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));

    expect(find.text('62'), findsOneWidget);
    expect(find.text('1 overdue task'), findsOneWidget);
    expect(find.text('Ship release'), findsOneWidget);
    expect(find.text('Read 20 pages'), findsOneWidget);
    expect(find.text('4d'), findsOneWidget);

    await tester.tap(find.text('Ship release'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));
    expect(api.lastPatchPath, '/api/tasks/t1');

    await tester.tap(find.text('Read 20 pages'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 200));
    expect(api.lastPostPath, '/api/habits/h1/toggle');
    expect(find.text('100'), findsOneWidget);
    expect(find.text('5d'), findsOneWidget);
  });
}
