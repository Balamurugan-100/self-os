import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../api/api_client.dart';
import '../theme.dart';

class LoginScreen extends StatefulWidget {
  final ApiClient api;
  final VoidCallback onSignedIn;

  const LoginScreen({super.key, required this.api, required this.onSignedIn});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  bool _isSignUp = false;
  bool _showServer = false;
  bool _loading = false;
  bool _obscure = true;
  String? _error;

  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  late final _serverCtrl = TextEditingController(text: widget.api.baseUrl);

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    _serverCtrl.dispose();
    super.dispose();
  }

  Future<void> _continueWithGoogle() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await widget.api.setBaseUrl(_serverCtrl.text);
      final uri = Uri.parse('${widget.api.baseUrl}/login/mobile');
      final launched = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!launched) {
        setState(() => _error = 'Could not open browser for Google sign-in.');
      }
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _submit() async {
    final email = _emailCtrl.text.trim();
    final password = _passwordCtrl.text;
    final name = _nameCtrl.text.trim();

    if (_isSignUp && name.isEmpty) {
      setState(() => _error = 'Enter your name.');
      return;
    }
    if (email.isEmpty || password.length < 8) {
      setState(() => _error = 'Valid email and 8+ char password required.');
      return;
    }

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      await widget.api.setBaseUrl(_serverCtrl.text);
      if (_isSignUp) {
        await widget.api.signUpEmail(name, email, password);
      } else {
        await widget.api.signInEmail(email, password);
      }
      widget.onSignedIn();
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 380),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 30,
                        height: 30,
                        decoration: BoxDecoration(
                          color: Obsidian.ink,
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: const Icon(Icons.blur_on_rounded, size: 18, color: Obsidian.bg),
                      ),
                      const SizedBox(width: 10),
                      const Text(
                        'SelfOS',
                        style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, letterSpacing: -0.5),
                      ),
                    ],
                  ),
                  const SizedBox(height: 36),
                  Text(
                    _isSignUp ? 'Create account' : 'Sign in',
                    style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w600, letterSpacing: -1.0),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Focus, habits, goals, learning, and money in one calm space.',
                    style: TextStyle(fontSize: 13.5, color: Obsidian.inkMuted, height: 1.4),
                  ),
                  const SizedBox(height: 28),
                  OutlinedButton.icon(
                    onPressed: _loading ? null : _continueWithGoogle,
                    style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)),
                    icon: const Icon(Icons.g_mobiledata_rounded, size: 22),
                    label: const Text('Continue with Google'),
                  ),
                  const SizedBox(height: 18),
                  const Row(
                    children: [
                      Expanded(child: Divider(color: Obsidian.hairline)),
                      Padding(
                        padding: EdgeInsets.symmetric(horizontal: 12),
                        child: Text('or', style: TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                      ),
                      Expanded(child: Divider(color: Obsidian.hairline)),
                    ],
                  ),
                  const SizedBox(height: 18),
                  ObsidianTabs(
                    items: const [('in', 'Sign in'), ('up', 'Create account')],
                    selected: _isSignUp ? 'up' : 'in',
                    onSelected: (v) => setState(() {
                      _isSignUp = v == 'up';
                      _error = null;
                    }),
                  ),
                  const SizedBox(height: 22),
                  if (_isSignUp) ...[
                    TextField(
                      controller: _nameCtrl,
                      textCapitalization: TextCapitalization.words,
                      decoration: const InputDecoration(hintText: 'Name'),
                    ),
                    const SizedBox(height: 12),
                  ],
                  TextField(
                    controller: _emailCtrl,
                    keyboardType: TextInputType.emailAddress,
                    autocorrect: false,
                    decoration: const InputDecoration(hintText: 'Email'),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _passwordCtrl,
                    obscureText: _obscure,
                    onSubmitted: (_) => _submit(),
                    decoration: InputDecoration(
                      hintText: 'Password',
                      suffixIcon: IconButton(
                        icon: Icon(
                          _obscure ? Icons.visibility_off_outlined : Icons.visibility_outlined,
                          size: 18,
                          color: Obsidian.inkMuted,
                        ),
                        onPressed: () => setState(() => _obscure = !_obscure),
                      ),
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(_error!, style: const TextStyle(fontSize: 12.5, color: Obsidian.coral)),
                  ],
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: _loading ? null : _submit,
                    child: _loading
                        ? const SizedBox(
                            height: 16,
                            width: 16,
                            child: CircularProgressIndicator(strokeWidth: 2, color: Obsidian.bg),
                          )
                        : Text(_isSignUp ? 'Continue' : 'Sign in'),
                  ),
                  const SizedBox(height: 20),
                  GestureDetector(
                    onTap: () => setState(() => _showServer = !_showServer),
                    child: Text(
                      _showServer ? 'Hide server' : 'Server endpoint',
                      textAlign: TextAlign.center,
                      style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted),
                    ),
                  ),
                  if (_showServer) ...[
                    const SizedBox(height: 10),
                    TextField(
                      controller: _serverCtrl,
                      keyboardType: TextInputType.url,
                      autocorrect: false,
                      decoration: const InputDecoration(hintText: ApiClient.defaultBaseUrl),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
