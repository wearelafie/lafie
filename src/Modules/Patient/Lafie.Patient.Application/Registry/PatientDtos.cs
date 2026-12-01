using Lafie.Core.Common;

namespace Lafie.Patient.Application.Registry;

/// <summary>Projection liste d'un patient (mappée par Dapper, par nom de colonne).</summary>
public sealed class PatientDto
{
    public Guid Id { get; init; }
    public Guid FacilityId { get; init; }
    public string RecordNumber { get; init; } = string.Empty;
    public string FamilyName { get; init; } = string.Empty;
    public string GivenName { get; init; } = string.Empty;
    public string? OtherNames { get; init; }
    public string Gender { get; init; } = string.Empty;
    public DateOnly? BirthDate { get; init; }
    public string BirthDatePrecision { get; init; } = string.Empty;
    public bool BirthDateEstimated { get; init; }
    public bool Deceased { get; init; }
    public DateOnly? DeceasedOn { get; init; }
    public string? Phone { get; init; }
    public string Status { get; init; } = string.Empty;
    public DateTime CreatedOnUtc { get; init; }
}

/// <summary>Projection d'un identifiant patient.</summary>
public sealed class PatientIdentifierDto
{
    public Guid Id { get; init; }
    public string System { get; init; } = string.Empty;
    public string Value { get; init; } = string.Empty;
    public string Use { get; init; } = string.Empty;
    public string? Assigner { get; init; }
}

/// <summary>Détail complet d'un patient (en-tête démographique + identifiants).</summary>
public sealed class PatientDetailDto
{
    public Guid Id { get; init; }
    public Guid FacilityId { get; init; }
    public string RecordNumber { get; init; } = string.Empty;
    public string FamilyName { get; init; } = string.Empty;
    public string GivenName { get; init; } = string.Empty;
    public string? OtherNames { get; init; }
    public string Gender { get; init; } = string.Empty;
    public DateOnly? BirthDate { get; init; }
    public string BirthDatePrecision { get; init; } = string.Empty;
    public bool BirthDateEstimated { get; init; }
    public bool Deceased { get; init; }
    public DateOnly? DeceasedOn { get; init; }
    public string? Phone { get; init; }
    public string? Email { get; init; }
    public string? MaritalStatus { get; init; }
    public string? BloodGroup { get; init; }
    public string? NationalityCode { get; init; }
    public string? CountryCode { get; init; }
    public string? RegionCode { get; init; }
    public string? PrefectureCode { get; init; }
    public string? CommuneCode { get; init; }
    public string? Locality { get; init; }
    public string? AddressLine { get; init; }
    public string Status { get; init; } = string.Empty;
    public string? Notes { get; init; }
    public DateOnly? VisitDate { get; init; }
    public DateTime CreatedOnUtc { get; init; }
    public DateTime? UpdatedOnUtc { get; init; }
    public IReadOnlyList<PatientIdentifierDto> Identifiers { get; init; } = [];
}

/// <summary>Données d'une ligne d'identifiant à l'enregistrement.</summary>
public sealed record PatientIdentifierInput(string System, string Value, string? Use, string? Assigner);

/// <summary>Filtre de recherche de patients.</summary>
/// <param name="AgeBand">Tranche d'âge : « 0-1 », « 1-5 », « 5-18 », « 18-65 » ou « 65+ ».</param>
/// <param name="Deceased">true = décédés uniquement, false = vivants uniquement, null = tous.</param>
public sealed record PatientFilter(
    string? Search, string? Gender, string? Status, string? BloodGroup, string? AgeBand, bool? Deceased,
    int Page, int PageSize)
{
    public int SafePage => Page < 1 ? 1 : Page;
    public int SafePageSize => PageSize is < 1 or > 200 ? 20 : PageSize;
    public int Offset => (SafePage - 1) * SafePageSize;
}

/// <summary>Port de persistance du registre patient.</summary>
public interface IPatientRepository
{
    Task AddAsync(Domain.Patient patient, IReadOnlyList<Domain.PatientIdentifier> identifiers, CancellationToken ct = default);
    Task<PatientDetailDto?> GetByIdAsync(Guid id, CancellationToken ct = default);
    Task<Domain.Patient?> FindAsync(Guid id, CancellationToken ct = default);
    Task<PagedResult<PatientDto>> SearchAsync(Guid facilityId, PatientFilter filter, CancellationToken ct = default);
    Task UpdateAsync(Domain.Patient patient, CancellationToken ct = default);
    Task AddIdentifierAsync(Domain.PatientIdentifier identifier, CancellationToken ct = default);
    Task RemoveIdentifierAsync(Guid patientId, Guid identifierId, CancellationToken ct = default);
    Task<bool> IdentifierExistsAsync(Guid facilityId, string system, string value, CancellationToken ct = default);
    Task<string> NextRecordNumberAsync(string prefix, CancellationToken ct = default);
}
