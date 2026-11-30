using Dapper;
using Lafie.Persistence;
using Lafie.Shared;

namespace Lafie.Patient.Infrastructure;

/// <summary>
/// Implémentation du port <see cref="IPatientDirectory"/> : résout un patient (schéma `patient`)
/// pour les autres modules, en renvoyant sa référence minimale (établissement, NDP, nom, statut).
/// </summary>
public sealed class PatientDirectory(IDbConnectionFactory connectionFactory) : IPatientDirectory
{
    public async Task<PatientRef?> FindAsync(Guid patientId, CancellationToken cancellationToken = default)
    {
        const string sql = """
            select id, facility_id, record_number,
                   trim(given_name || ' ' || family_name) as display_name, status
            from patient.patients where id = @patientId
            """;
        using var connection = await connectionFactory.OpenConnectionAsync(cancellationToken);
        var row = await connection.QuerySingleOrDefaultAsync<Row>(
            new CommandDefinition(sql, new { patientId }, cancellationToken: cancellationToken));
        return row is null ? null : new PatientRef(row.Id, row.Facility_Id, row.Record_Number, row.Display_Name, row.Status);
    }

    private sealed record Row
    {
        public Guid Id { get; init; }
        public Guid Facility_Id { get; init; }
        public string Record_Number { get; init; } = string.Empty;
        public string Display_Name { get; init; } = string.Empty;
        public string Status { get; init; } = string.Empty;
    }
}
