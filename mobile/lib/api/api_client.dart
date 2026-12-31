import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class UnauthorizedException implements Exception {
  final String message;
  const UnauthorizedException([this.message = 'Please sign in again']);
  @override
  String toString() => message;
}

class ApiException implements Exception {
  final String message;
  final int statusCode;
  const ApiException(this.message, this.statusCode);
  @override
  String toString() => message;
}

class AuthUser {
  final String id;
  final String name;
  final String email;

  const AuthUser({required this.id, required this.name, required this.email});

  factory AuthUser.fromJson(Map<String, dynamic> json) => AuthUser(
        id: '${json['id'] ?? ''}',
        name: '${json['name'] ?? ''}',
        email: '${json['email'] ?? ''}',
      );
}

class ApiClient {
  static const defaultBaseUrl = 'https://self-os-weld.vercel.app';
  static const _kBaseUrl = 'selfos_base_url';
  static const _kToken = 'selfos_auth_token';
  static const _kCookie = 'selfos_auth_cookie';

  String baseUrl = defaultBaseUrl;
  String? _token;
  String? _cookie;
  AuthUser? currentUser;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    baseUrl = prefs.getString(_kBaseUrl) ?? defaultBaseUrl;
    _token = prefs.getString(_kToken);
    _cookie = prefs.getString(_kCookie);
  }

  Future<void> setBaseUrl(String url) async {
    final cleaned = url.trim().replaceAll(RegExp(r'/+$'), '');
    baseUrl = cleaned.isEmpty ? defaultBaseUrl : cleaned;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kBaseUrl, baseUrl);
  }

  Future<void> _saveAuth({String? token, String? cookie}) async {
    final prefs = await SharedPreferences.getInstance();
    if (token != null && token.isNotEmpty) {
      _token = token;
      await prefs.setString(_kToken, token);
    }
    if (cookie != null && cookie.isNotEmpty) {
      _cookie = cookie;
      await prefs.setString(_kCookie, cookie);
    }
  }

  Future<void> clearAuth() async {
    _token = null;
    _cookie = null;
    currentUser = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_kToken);
    await prefs.remove(_kCookie);
  }

  bool get hasSession =>
      (_token != null && _token!.isNotEmpty) ||
      (_cookie != null && _cookie!.isNotEmpty);

  Map<String, String> _headers({bool json = true}) {
    final map = <String, String>{'Accept': 'application/json'};
    if (json) map['Content-Type'] = 'application/json';
    if (_token != null && _token!.isNotEmpty) {
      map['Authorization'] = 'Bearer $_token';
    }
    if (_cookie != null && _cookie!.isNotEmpty) {
      map['Cookie'] = _cookie!;
    }
    map['Origin'] = baseUrl;
    return map;
  }

  String _extractCookieHeader(String? rawSetCookie) {
    if (rawSetCookie == null || rawSetCookie.isEmpty) return '';
    // Split on comma only before cookie key=val pairs (skip Expires dates)
    final parts = rawSetCookie.split(RegExp(r',(?=\s*[^;=]+=[^;]*)'));
    final pairs = <String>[];
    for (final part in parts) {
      final kv = part.split(';').first.trim();
      if (kv.contains('=')) pairs.add(kv);
    }
    return pairs.join('; ');
  }

  Future<AuthUser?> restoreSession() async {
    if (!hasSession) return null;
    try {
      final res = await http.get(
        Uri.parse('$baseUrl/api/auth/mobile-token'),
        headers: _headers(json: false),
      );
      if (res.statusCode != 200) return null;
      final decoded = jsonDecode(res.body);
      if (decoded is Map<String, dynamic> && decoded['user'] is Map<String, dynamic>) {
        final token = decoded['token']?.toString();
        if (token != null && token.isNotEmpty) {
          await _saveAuth(token: token);
        }
        currentUser = AuthUser.fromJson(decoded['user'] as Map<String, dynamic>);
        return currentUser;
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  Future<AuthUser> signInWithToken(String token) async {
    await _saveAuth(token: token);
    final user = await restoreSession();
    if (user == null) {
      await clearAuth();
      throw const ApiException('Google sign-in session could not be verified', 401);
    }
    return user;
  }

  Future<AuthUser> signInEmail(String email, String password) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/auth/sign-in/email'),
      headers: _headers(),
      body: jsonEncode({'email': email.trim(), 'password': password}),
    );
    return _handleAuthResponse(res);
  }

  Future<AuthUser> signUpEmail(String name, String email, String password) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/auth/sign-up/email'),
      headers: _headers(),
      body: jsonEncode({
        'name': name.trim(),
        'email': email.trim(),
        'password': password,
      }),
    );
    return _handleAuthResponse(res);
  }

  Future<AuthUser> _handleAuthResponse(http.Response res) async {
    final body = _tryDecode(res.body);
    if (res.statusCode < 200 || res.statusCode >= 300) {
      final msg = body is Map ? (body['message'] ?? body['error']) : null;
      throw ApiException('${msg ?? 'Authentication failed (${res.statusCode})'}', res.statusCode);
    }

    final headerToken = res.headers['set-auth-token'];
    final bodyToken = body is Map ? body['token']?.toString() : null;
    final cookie = _extractCookieHeader(res.headers['set-cookie']);

    await _saveAuth(
      token: (headerToken != null && headerToken.isNotEmpty) ? headerToken : bodyToken,
      cookie: cookie,
    );

    if (body is Map<String, dynamic> && body['user'] is Map<String, dynamic>) {
      currentUser = AuthUser.fromJson(body['user'] as Map<String, dynamic>);
      return currentUser!;
    }

    final restored = await restoreSession();
    if (restored != null) return restored;
    throw const ApiException('Signed in, but could not load session', 500);
  }

  Future<void> signOut() async {
    try {
      await http.post(
        Uri.parse('$baseUrl/api/auth/sign-out'),
        headers: _headers(),
        body: '{}',
      );
    } catch (_) {
      // Clear local session regardless of network state.
    }
    await clearAuth();
  }

  Future<dynamic> get(String path) async {
    final res = await http.get(Uri.parse('$baseUrl$path'), headers: _headers(json: false));
    return _handleJson(res);
  }

  Future<dynamic> post(String path, Map<String, dynamic> body) async {
    final res = await http.post(
      Uri.parse('$baseUrl$path'),
      headers: _headers(),
      body: jsonEncode(body),
    );
    return _handleJson(res);
  }

  Future<dynamic> patch(String path, Map<String, dynamic> body) async {
    final res = await http.patch(
      Uri.parse('$baseUrl$path'),
      headers: _headers(),
      body: jsonEncode(body),
    );
    return _handleJson(res);
  }

  Future<dynamic> delete(String path) async {
    final res = await http.delete(Uri.parse('$baseUrl$path'), headers: _headers(json: false));
    return _handleJson(res);
  }

  dynamic _handleJson(http.Response res) {
    if (res.statusCode == 401) {
      throw const UnauthorizedException();
    }
    final decoded = _tryDecode(res.body);
    if (res.statusCode < 200 || res.statusCode >= 300) {
      final msg = decoded is Map ? (decoded['error'] ?? decoded['message']) : null;
      throw ApiException('${msg ?? 'Request failed (${res.statusCode})'}', res.statusCode);
    }
    return decoded;
  }

  dynamic _tryDecode(String raw) {
    if (raw.isEmpty) return null;
    try {
      return jsonDecode(raw);
    } catch (_) {
      return null;
    }
  }
}
