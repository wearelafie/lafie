using Lafie.Core.Common;
using Lafie.Core.Domain;

namespace Lafie.Patient.Domain;

/// <summary>
/// Dossier patient (registre maître / MPI). Démographie cœur + numéro de dossier interne (NDP,
/// unique global, immuable) + identifiants nationaux optionnels (<see cref="PatientIdentifier"/>).
/// L'accès est borné à l'établissement (<see cref="FacilityId"/>) ; le rattachement inter-établissements
/// (PIXm/PDQm) et le dédoublonnage (Status=Merged) sont prévus pour une phase ultérieure.
/// </summary>
public sealed class Patient : AggregateRoot<Guid>
{
    public const int NameMaxLength = 150;
    public const int RecordNumberMaxLength = 30;
    public const int ShortTextMaxLength = 100;
    public const int NotesMaxLength = 1000;

    public Guid FacilityId { get; private set; }
    public string RecordNumber { get; private set; } = string.Empty;
    public string FamilyName { get; private set; } = string.Empty;
    public string GivenName { get; private set; } = string.Empty;
    public string? OtherNames { get; private set; }
    public Gender Gender { get; private set; }
    public DateOnly? BirthDate { get; private set; }
    public BirthDatePrecision BirthDatePrecision { get; private set; }
    public bool BirthDateEstimated { get; private set; }
    public bool Deceased { get; private set; }
    public DateOnly? DeceasedOn { get; private set; }
    public string? Phone { get; private set; }
    public string? Email { get; private set; }
    public MaritalStatus? MaritalStatus { get; private set; }
    public BloodGroup? BloodGroup { get; private set; }
    public string? NationalityCode { get; private set; }
    // Adresse structurée (mêmes champs que l'établissement ; VO dédié à venir si besoin).
    public string? CountryCode { get; private set; }
    public string? RegionCode { get; private set; }
    public string? PrefectureCode { get; private set; }
    public string? CommuneCode { get; private set; }
    public string? Locality { get; private set; }
    public string? AddressLine { get; private set; }
    public PatientStatus Status { get; private set; }
    public Guid? MergedIntoId { get; private set; }
    public string? Notes { get; private set; }
    public DateOnly? VisitDate { get; private set; }
    public DateTimeOffset CreatedOnUtc { get; private set; }
    public DateTimeOffset? UpdatedOnUtc { get; private set; }

    private Patient() { }

    /// <summary>Données démographiques modifiables (regroupées pour alléger les signatures).</summary>
    public sealed record Demographics(
        string FamilyName, string GivenName, string? OtherNames, Gender Gender,
        DateOnly? BirthDate, BirthDatePrecision BirthDatePrecision, bool BirthDateEstimated,
        string? Phone, string? Email, MaritalStatus? MaritalStatus, BloodGroup? BloodGroup, string? NationalityCode,
        string? CountryCode, string? RegionCode, string? PrefectureCode, string? CommuneCode,
        string? Locality, string? AddressLine, string? Notes, DateOnly? VisitDate);

    public static Result<Patient> Create(Guid facilityId, string recordNumber, Demographics d)
    {
        if (facilityId == Guid.Empty) return Result.Failure<Patient>("Établissement obligatoire.");
        if (string.IsNullOrWhiteSpace(recordNumber)) return Result.Failure<Patient>("Le numéro de dossier est obligatoire.");

        var patient = new Patient
        {
            Id = Guid.NewGuid(),
            FacilityId = facilityId,
            RecordNumber = recordNumber.Trim()[..Math.Min(recordNumber.Trim().Length, RecordNumberMaxLength)],
            Status = PatientStatus.Active,
            CreatedOnUtc = DateTimeOffset.UtcNow,
        };

        var apply = patient.ApplyDemographics(d);
        if (apply.IsFailure) return Result.Failure<Patient>(apply.Error!);
        return Result.Success(patient);
    }

    public Result EditDemographics(Demographics d)
    {
        var apply = ApplyDemographics(d);
        if (apply.IsFailure) return apply;
        Touch();
        return Result.Success();
    }

    public Result MarkDeceased(DateOnly? deceasedOn)
    {
        if (deceasedOn is { } dt && dt > DateOnly.FromDateTime(DateTime.UtcNow))
            return Result.Failure("La date de décès ne peut pas être future.");
        Deceased = true;
        DeceasedOn = deceasedOn;
        Touch();
        return Result.Success();
    }

    public void SetStatus(bool active)
    {
        if (Status == PatientStatus.Merged) return; // un dossier fusionné ne se réactive pas ici
        Status = active ? PatientStatus.Active : PatientStatus.Inactive;
        Touch();
    }

    /// <summary>Fusionne ce dossier (doublon) dans un dossier cible : statut Merged + référence conservée.</summary>
    public Result MergeInto(Guid targetId)
    {
        if (targetId == Id) return Result.Failure("Un dossier ne peut pas être fusionné avec lui-même.");
        if (Status == PatientStatus.Merged) return Result.Failure("Ce dossier est déjà fusionné.");
        Status = PatientStatus.Merged;
        MergedIntoId = targetId;
        Touch();
        return Result.Success();
    }

    public string DisplayName => $"{GivenName} {FamilyName}".Trim();

    private Result ApplyDemographics(Demographics d)
    {
        if (string.IsNullOrWhiteSpace(d.FamilyName)) return Result.Failure("Le nom de famille est obligatoire.");
        if (string.IsNullOrWhiteSpace(d.GivenName)) return Result.Failure("Le prénom est obligatoire.");
        if (d.BirthDate is { } bd && bd > DateOnly.FromDateTime(DateTime.UtcNow))
            return Result.Failure("La date de naissance ne peut pas être future.");
        if (d.NationalityCode is { Length: > 0 } nc && nc.Trim().Length != 2)
            return Result.Failure("Le code nationalité doit être au format ISO (2 lettres).");
        if (d.CountryCode is { Length: > 0 } cc && cc.Trim().Length != 2)
            return Result.Failure("Le code pays doit être au format ISO (2 lettres).");

        FamilyName = Clamp(d.FamilyName, NameMaxLength)!;
        GivenName = Clamp(d.GivenName, NameMaxLength)!;
        OtherNames = Clamp(d.OtherNames, NameMaxLength);
        Gender = d.Gender;
        BirthDate = d.BirthDate;
        BirthDatePrecision = d.BirthDatePrecision;
        BirthDateEstimated = d.BirthDateEstimated;
        Phone = Clamp(d.Phone, ShortTextMaxLength);
        Email = Clamp(d.Email, ShortTextMaxLength);
        MaritalStatus = d.MaritalStatus;
        BloodGroup = d.BloodGroup;
        NationalityCode = d.NationalityCode is { Length: > 0 } ? d.NationalityCode.Trim().ToUpperInvariant() : null;
        CountryCode = d.CountryCode is { Length: > 0 } ? d.CountryCode.Trim().ToUpperInvariant() : null;
        RegionCode = Clamp(d.RegionCode, ShortTextMaxLength);
        PrefectureCode = Clamp(d.PrefectureCode, ShortTextMaxLength);
        CommuneCode = Clamp(d.CommuneCode, ShortTextMaxLength);
        Locality = Clamp(d.Locality, ShortTextMaxLength);
        AddressLine = Clamp(d.AddressLine, NotesMaxLength);
        Notes = Clamp(d.Notes, NotesMaxLength);
        VisitDate = d.VisitDate;
        return Result.Success();
    }

    public static Patient Rehydrate(Action<Patient> hydrate)
    {
        var p = new Patient();
        hydrate(p);
        return p;
    }

    // Setters internes pour la réhydratation (repository).
    internal void SetId(Guid id) => Id = id;
    internal void HydrateCore(Guid facilityId, string recordNumber, PatientStatus status, Guid? mergedIntoId,
        DateTimeOffset createdOnUtc, DateTimeOffset? updatedOnUtc)
    { FacilityId = facilityId; RecordNumber = recordNumber; Status = status; MergedIntoId = mergedIntoId;
      CreatedOnUtc = createdOnUtc; UpdatedOnUtc = updatedOnUtc; }
    internal void HydrateDemographics(string familyName, string givenName, string? otherNames, Gender gender,
        DateOnly? birthDate, BirthDatePrecision birthDatePrecision, bool birthDateEstimated, bool deceased, DateOnly? deceasedOn,
        string? phone, string? email, MaritalStatus? maritalStatus, BloodGroup? bloodGroup, string? nationalityCode,
        string? countryCode, string? regionCode, string? prefectureCode, string? communeCode, string? locality, string? addressLine, string? notes,
        DateOnly? visitDate)
    { FamilyName = familyName; GivenName = givenName; OtherNames = otherNames; Gender = gender;
      BirthDate = birthDate; BirthDatePrecision = birthDatePrecision; BirthDateEstimated = birthDateEstimated;
      Deceased = deceased; DeceasedOn = deceasedOn; Phone = phone; Email = email; MaritalStatus = maritalStatus; BloodGroup = bloodGroup; NationalityCode = nationalityCode;
      CountryCode = countryCode; RegionCode = regionCode; PrefectureCode = prefectureCode; CommuneCode = communeCode;
      Locality = locality; AddressLine = addressLine; Notes = notes; VisitDate = visitDate; }

    private void Touch() => UpdatedOnUtc = DateTimeOffset.UtcNow;

    private static string? Clamp(string? s, int max)
        => string.IsNullOrWhiteSpace(s) ? null : s.Trim()[..Math.Min(s.Trim().Length, max)];
}
