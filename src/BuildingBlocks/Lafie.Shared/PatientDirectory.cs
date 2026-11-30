namespace Lafie.Shared;

/// <summary>Référence minimale d'un patient, exposée aux autres modules (lecture seule).</summary>
public sealed record PatientRef(Guid Id, Guid FacilityId, string RecordNumber, string DisplayName, string Status);

/// <summary>
/// Port inter-module (lecture seule) de résolution d'un patient par son identifiant.
/// Implémenté par le module Patient ; consommé par Pharmacy (et à terme Encounter, Laboratory…)
/// pour rattacher une ressource à un dossier patient sans référence directe entre modules.
/// </summary>
public interface IPatientDirectory
{
    Task<PatientRef?> FindAsync(Guid patientId, CancellationToken cancellationToken = default);
}
