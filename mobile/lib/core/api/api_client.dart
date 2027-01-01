import 'dart:convert';

import 'package:http/http.dart' as http;

import '../config/app_config.dart';

class ApiException implements Exception {
  ApiException(this.message, {this.statusCode, this.data});

  final String message;
  final int? statusCode;
  final Map<String, dynamic>? data;

  @override
  String toString() => message;
}

class ApiClient {
  ApiClient({http.Client? httpClient, String? baseUrl})
      : _client = httpClient ?? http.Client(),
        _baseUrl = baseUrl ?? AppConfig.apiBaseUrl;

  final http.Client _client;
  String _baseUrl;
  String? _token;

  String get baseUrl => _baseUrl;

  void setBaseUrl(String baseUrl) {
    _baseUrl = baseUrl.trim().replaceAll(RegExp(r'/+$'), '');
  }

  void setToken(String? token) {
    _token = token;
  }

  Map<String, String> _headers() => {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        if (_token != null && _token!.isNotEmpty)
          'Authorization': 'Bearer $_token',
      };

  Uri _uri(String path) => Uri.parse('$_baseUrl$path');

  Future<Map<String, dynamic>> get(String path) async {
    return _send(() => _client.get(_uri(path), headers: _headers()));
  }

  Future<Map<String, dynamic>> post(
    String path, {
    Map<String, dynamic>? body,
  }) async {
    return _send(
      () => _client.post(
        _uri(path),
        headers: _headers(),
        body: body != null ? jsonEncode(body) : null,
      ),
    );
  }

  Future<Map<String, dynamic>> patch(
    String path, {
    Map<String, dynamic>? body,
  }) async {
    return _send(
      () => _client.patch(
        _uri(path),
        headers: _headers(),
        body: body != null ? jsonEncode(body) : null,
      ),
    );
  }

  Future<Map<String, dynamic>> delete(String path) async {
    return _send(() => _client.delete(_uri(path), headers: _headers()));
  }

  Future<Map<String, dynamic>> _send(
    Future<http.Response> Function() request,
  ) async {
    try {
      final response = await request().timeout(const Duration(seconds: 15));
      final bodyText = response.bodyBytes.isNotEmpty
          ? utf8.decode(response.bodyBytes, allowMalformed: true).trim()
          : '';

      Map<String, dynamic> decoded = <String, dynamic>{};
      var parsedJson = bodyText.isEmpty;
      if (bodyText.isNotEmpty) {
        try {
          final raw = jsonDecode(bodyText);
          if (raw is Map<String, dynamic>) {
            decoded = raw;
            parsedJson = true;
          } else if (raw is Map) {
            decoded = raw.map((k, v) => MapEntry(k.toString(), v));
            parsedJson = true;
          }
        } on FormatException {
          parsedJson = false;
        }
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        final serverError = decoded['error'] as String?;
        final fallbackMessage = response.statusCode == 404
            ? 'This feature is not available on the server yet (HTTP 404).'
            : 'Server error (HTTP ${response.statusCode}). Please try again.';
        throw ApiException(
          serverError ?? fallbackMessage,
          statusCode: response.statusCode,
          data: decoded,
        );
      }

      if (!parsedJson) {
        throw ApiException(
          'Unexpected response from server. Please try again.',
          statusCode: response.statusCode,
        );
      }

      return decoded;
    } on ApiException {
      rethrow;
    } catch (e) {
      throw ApiException('Network error: ${e.toString()}');
    }
  }
}
