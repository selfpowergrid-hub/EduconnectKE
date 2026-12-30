import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;

import '../config/env.dart';

/// Where the crew gets a newer version: a page of the school's website (public/bus-app/index.html).
const updatePage = '${Env.siteUrl}/bus-app/index.html';

/// Whether the website has a newer version than this one. False whenever that is not known: a doubt
/// must never stand in the way of a trip.
final newerVersionProvider = FutureProvider<bool>((ref) async {
  if (Env.siteUrl.isEmpty || Env.build == 0) return false;
  try {
    final answer = await http.get(Uri.parse('${Env.siteUrl}/bus-app/app.json')).timeout(const Duration(seconds: 10));
    return answer.statusCode == 200 && isNewer(answer.body, Env.build);
  } catch (_) {
    return false;
  }
});

/// [body] is app.json: `{"version": "1.0.1", "build": 2, "file": "https://…"}`. Without a file it is not out yet.
bool isNewer(String body, int build) => switch (jsonDecode(body)) {
      {'build': final int newest, 'file': final String file} => newest > build && file.isNotEmpty,
      _ => false,
    };
