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
import 'screens/tasks_screen.dart';
import 'theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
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

  @override
  Widget build(BuildContext context) {
    final screens = [
      InsightsScreen(
        api: widget.api,
        onJumpTab: (i) => setState(() => _index = i),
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

    return Scaffold(
      body: IndexedStack(index: _index, children: screens),
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          color: Obsidian.bg,
          border: Border(top: BorderSide(color: Obsidian.hairline, width: 0.6)),
        ),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 60,
            child: Row(
              children: List.generate(navItems.length, (i) {
                final active = i == _index;
                final item = navItems[i];
                return Expanded(
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: () => setState(() => _index = i),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          item.$1,
                          size: 21,
                          color: active ? Obsidian.ink : Obsidian.inkMuted,
                        ),
                        const SizedBox(height: 3),
                        Text(
                          item.$2,
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: active ? FontWeight.w600 : FontWeight.w400,
                            color: active ? Obsidian.ink : Obsidian.inkMuted,
                            letterSpacing: 0.1,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }),
            ),
          ),
        ),
      ),
    );
  }
}
