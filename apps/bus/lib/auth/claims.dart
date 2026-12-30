/// What someone does on a bus, from `get_transport_jobs()`.
enum AppRole { assistant, driver }

AppRole? appRoleFromName(String name) {
  for (final r in AppRole.values) {
    if (r.name == name) return r;
  }
  return null;
}

class RoleChoice {
  const RoleChoice({required this.role, this.schoolId, this.schoolName, this.refId});
  final AppRole role;
  final String? schoolId;
  final String? schoolName;

  /// Their record on the staff list of [schoolId].
  final String? refId;

  Map<String, Object?> toJson() => {'role': role.name, 'schoolId': schoolId, 'refId': refId};

  static RoleChoice? fromJson(Map<String, Object?> json) {
    final role = appRoleFromName('${json['role']}');
    if (role == null) return null;
    return RoleChoice(role: role, schoolId: json['schoolId'] as String?, refId: json['refId'] as String?);
  }

  bool sameAs(RoleChoice other) => role == other.role && schoolId == other.schoolId;

  @override
  bool operator ==(Object other) => other is RoleChoice && sameAs(other) && refId == other.refId;

  @override
  int get hashCode => Object.hash(role, schoolId, refId);

  @override
  String toString() => 'RoleChoice($role, $schoolId, $refId)';
}

/// One choice for each school where they are in the crew. [access] is `{'jobs': [...]}`.
List<RoleChoice> roleChoices(Map<String, dynamic> access) => [
      for (final job in (access['jobs'] as List?) ?? const [])
        if (appRoleFromName('${(job as Map)['job']}') case final role?)
          RoleChoice(role: role, schoolId: job['school_id'] as String?, schoolName: job['school'] as String?, refId: job['staff_id'] as String?),
    ];
