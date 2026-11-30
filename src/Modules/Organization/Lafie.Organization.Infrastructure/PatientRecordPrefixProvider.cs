using Dapper;
using Lafie.Persistence;
using Lafie.Shared;

namespace Lafie.Organization.Infrastructure;

/// <summary>
/// Implémentation du port <see cref="IPatientRecordPrefixProvider"/> : lit le préfixe de numéro de
/// dossier configuré sur l'établissement (schéma `organization`). Renvoie « PAT » par défaut.
/// </summary>
public sealed class PatientRecordPrefixProvider(IDbConnectionFactory connectionFactory) : IPatientRecordPrefixProvider
{
    public async Task<string> GetPrefixAsync(Guid facilityId, CancellationToken cancellationToken = default)
    {
        const string sql = "select patient_record_prefix from organization.organizations where id = @facilityId";
        using var connection = await connectionFactory.OpenConnectionAsync(cancellationToken);
        var prefix = await connection.ExecuteScalarAsync<string?>(
            new CommandDefinition(sql, new { facilityId }, cancellationToken: cancellationToken));
        return string.IsNullOrWhiteSpace(prefix) ? "PAT" : prefix;
    }
}
