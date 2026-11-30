using Lafie.Core.Common;

namespace Lafie.Patient.Domain;

/// <summary>
/// Identifiant externe d'un patient (NIF, AMU, INS, passeport…), stocké de façon générique
/// (system + value) pour rester agnostique au pays. Le numéro de dossier (NDP) interne, lui,
/// vit sur l'agrégat <see cref="Patient"/> (toujours présent, 1:1).
/// </summary>
public sealed class PatientIdentifier
{
    public const int SystemMaxLength = 200;
    public const int ValueMaxLength = 100;
    public const int AssignerMaxLength = 200;

    public Guid Id { get; private set; }
    public Guid PatientId { get; private set; }
    public string System { get; private set; } = string.Empty;
    public string Value { get; private set; } = string.Empty;
    public IdentifierUse Use { get; private set; }
    public string? Assigner { get; private set; }

    private PatientIdentifier() { }

    public static Result<PatientIdentifier> Create(Guid patientId, string system, string value, IdentifierUse use, string? assigner)
    {
        if (patientId == Guid.Empty) return Result.Failure<PatientIdentifier>("Patient obligatoire.");
        if (string.IsNullOrWhiteSpace(system)) return Result.Failure<PatientIdentifier>("Le système de l'identifiant est obligatoire.");
        if (string.IsNullOrWhiteSpace(value)) return Result.Failure<PatientIdentifier>("La valeur de l'identifiant est obligatoire.");

        return Result.Success(new PatientIdentifier
        {
            Id = Guid.NewGuid(),
            PatientId = patientId,
            System = Clamp(system, SystemMaxLength)!,
            Value = Clamp(value, ValueMaxLength)!,
            Use = use,
            Assigner = Clamp(assigner, AssignerMaxLength),
        });
    }

    public static PatientIdentifier Rehydrate(Guid id, Guid patientId, string system, string value, IdentifierUse use, string? assigner)
        => new() { Id = id, PatientId = patientId, System = system, Value = value, Use = use, Assigner = assigner };

    private static string? Clamp(string? s, int max)
        => string.IsNullOrWhiteSpace(s) ? null : s.Trim()[..Math.Min(s.Trim().Length, max)];
}
