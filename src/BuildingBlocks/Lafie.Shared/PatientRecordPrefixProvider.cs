namespace Lafie.Shared;

/// <summary>
/// Port inter-module (lecture seule) exposant le préfixe de numéro de dossier patient configuré
/// pour un établissement. Implémenté par le module Organization ; consommé par le module Patient
/// pour générer les numéros de dossier (NDP) sans référence directe entre modules.
/// </summary>
public interface IPatientRecordPrefixProvider
{
    /// <summary>Préfixe configuré pour l'établissement (défaut « PAT » si absent).</summary>
    Task<string> GetPrefixAsync(Guid facilityId, CancellationToken cancellationToken = default);
}
