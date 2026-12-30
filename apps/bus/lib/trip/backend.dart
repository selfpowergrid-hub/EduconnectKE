import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../data/backend.dart';
import 'models.dart';

/// The server will not take this trip from this person (for example, removed from the bus).
/// Anything else that goes wrong is treated as no signal and tried again.
class TripRefused implements Exception {
  const TripRefused(this.code);
  final String code;
}

abstract class TripBackend {
  /// Throws [TripRefused] when this person is not crew any more, or their sign-in was ended.
  Future<Json> crewDay(String staffId);
  Future<Json> syncTrip(Json data);

  /// Matches and outings of their bus in the coming two weeks: what [Booking.fromJson] reads.
  Future<List<dynamic>> bookings(String staffId);
}

final tripBackendProvider = Provider<TripBackend>((ref) => _SupabaseTripBackend(ref.watch(supabaseProvider)));

class _SupabaseTripBackend implements TripBackend {
  _SupabaseTripBackend(this._db);
  final SupabaseClient _db;

  @override
  Future<Json> crewDay(String staffId) async {
    try {
      return Json.from(await _db.rpc<dynamic>('get_transport_crew_day', params: {'p_staff_id': staffId}) as Map);
    } on PostgrestException catch (e) {
      if (e.code == '42501') throw TripRefused(e.code!);
      rethrow;
    }
  }

  @override
  Future<List<dynamic>> bookings(String staffId) async => await _db.rpc<dynamic>('get_transport_crew_bookings', params: {'p_staff_id': staffId}) as List;

  @override
  Future<Json> syncTrip(Json data) async {
    try {
      return Json.from(await _db.rpc<dynamic>('sync_transport_trip', params: {'p_data': data}) as Map);
    } on PostgrestException catch (e) {
      const refusals = {'42501', '22023', 'SR005', 'SR006'}; // raised by sync_transport_trip itself
      if (refusals.contains(e.code)) throw TripRefused(e.code!);
      rethrow;
    }
  }
}
