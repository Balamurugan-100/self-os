import 'dart:async';
import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'api/api_client.dart';
import 'screens/finance_screen.dart';
import 'screens/goals_screen.dart';
import 'screens/habits_screen.dart';
import 'screens/insights_screen.dart';
import 'screens/learning_screen.dart';
import 'screens/login_screen.dart';
import 'screens/more_screen.dart';
import 'screens/review_screen.dart';
import 'services/notification_service.dart';
import 'widgets/active_focus_banner.dart';
import 'screens/tasks_screen.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await NotificationService.instance.init();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
      systemNavigationBarColor: Obsidian.bg,
      systemNavigationBarIconBrightness: Brightness.light,
    ),
  );
  runApp(const SelfOSApp());
}

class SelfOSApp extends StatefulWidget {
  const SelfOSApp({super.key});

  @override
  State<SelfOSApp> createState() => _SelfOSAppState();
}

class _SelfOSAppState extends State<SelfOSApp> {
  final ApiClient _api = ApiClient();
  final AppLinks _appLinks = AppLinks();
  StreamSubscription<Uri>? _linkSub;
  bool _booting = true;
  bool _signedIn = false;

  @override
  void initState() {
    super.initState();
    _boot();
    _listenDeepLinks();
  }

  @override
  void dispose() {
    _linkSub?.cancel();
    super.dispose();
  }

  Future<void> _handleAuthUri(Uri uri) async {
    if (uri.scheme != 'selfos' || uri.host != 'auth') return;
    final token = uri.queryParameters['token'];
    if (token == null || token.isEmpty) return;
    try {
      await _api.init();
      await _api.signInWithToken(token);
      if (mounted) {
        setState(() {
          _signedIn = true;
          _booting = false;
        });
      }
    } catch (_) {
      // Leave user on login screen if token is invalid/expired.
    }
  }

  void _listenDeepLinks() {
    _linkSub = _appLinks.uriLinkStream.listen(_handleAuthUri);
    _appLinks.getInitialLink().then((uri) {
      if (uri != null) _handleAuthUri(uri);
    });
  }

  Future<void> _boot() async {
    await _api.init();
    final user = await _api.restoreSession();
    if (mounted) {
      setState(() {
        _signedIn = user != null;
        _booting = false;
      });
    }
  }

  void _handleUnauthorized() {
    _api.clearAuth();
    if (mounted) setState(() => _signedIn = false);
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SelfOS',
      debugShowCheckedModeBanner: false,
      theme: buildObsidianTheme(),
      darkTheme: buildObsidianTheme(),
      themeMode: ThemeMode.dark,
      home: _booting
          ? const Scaffold(
              body: Center(
                child: SizedBox(
                  width: 22,
                  height: 22,
                  child: CircularProgressIndicator(strokeWidth: 2, color: Obsidian.inkSecondary),
                ),
              ),
            )
          : _signedIn
              ? _HomeShell(
                  api: _api,
                  onSignedOut: () => setState(() => _signedIn = false),
                  onUnauthorized: _handleUnauthorized,
                )
              : LoginScreen(
                  api: _api,
                  onSignedIn: () => setState(() => _signedIn = true),
                ),
    );
  }
}

class _HomeShell extends StatefulWidget {
  final ApiClient api;
  final VoidCallback onSignedOut;
  final VoidCallback onUnauthorized;

  const _HomeShell({
    required this.api,
    required this.onSignedOut,
    required this.onUnauthorized,
  });

  @override
  State<_HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<_HomeShell> {
  int _index = 0;
  final _visited = {0};

  void _select(int index) {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _visited.add(index);
      _index = index;
    });
  }

  void _openGoals() {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => GoalsScreen(api: widget.api, onUnauthorized: widget.onUnauthorized),
      ),
    );
  }

  void _openLearning() {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => LearningScreen(api: widget.api, onUnauthorized: widget.onUnauthorized),
      ),
    );
  }

  void _openReview() {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ReviewScreen(api: widget.api, onUnauthorized: widget.onUnauthorized),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final screens = [
      InsightsScreen(
        api: widget.api,
        active: _index == 0,
        onJumpTab: _select,
        onOpenGoals: _openGoals,
        onOpenLearning: _openLearning,
        onUnauthorized: widget.onUnauthorized,
      ),
      TasksScreen(api: widget.api, onUnauthorized: widget.onUnauthorized),
      HabitsScreen(api: widget.api, onUnauthorized: widget.onUnauthorized),
      FinanceScreen(api: widget.api, onUnauthorized: widget.onUnauthorized),
      MoreScreen(
        api: widget.api,
        onOpenGoals: _openGoals,
        onOpenLearning: _openLearning,
        onOpenReview: _openReview,
        onSignedOut: widget.onSignedOut,
      ),
    ];

    const navItems = [
      (Icons.blur_on_rounded, 'Today'),
      (Icons.check_circle_outline_rounded, 'Focus'),
      (Icons.grain_rounded, 'Habits'),
      (Icons.wallet_outlined, 'Money'),
      (Icons.apps_rounded, 'More'),
    ];

    return PopScope(
      canPop: _index == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && _index != 0) _select(0);
      },
      child: Scaffold(
        body: Column(
          children: [
            Expanded(
              child: IndexedStack(
                index: _index,
                children: [
                  for (var i = 0; i < screens.length; i++)
                    _visited.contains(i) ? screens[i] : const SizedBox.shrink(),
                ],
              ),
            ),
            ActiveFocusBanner(api: widget.api, onUnauthorized: widget.onUnauthorized),
          ],
        ),
        bottomNavigationBar: NavigationBar(
          selectedIndex: _index,
          onDestinationSelected: _select,
          backgroundColor: Obsidian.surface,
          indicatorColor: Obsidian.accentSoft,
          height: 72,
          destinations: [
            for (final item in navItems)
              NavigationDestination(
                icon: Icon(item.$1),
                selectedIcon: Icon(item.$1, color: Obsidian.accent),
                label: item.$2,
              ),
          ],
        ),
      ),
    );
  }
}
