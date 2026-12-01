using System.Text;
using Dapper;
using Lafie.Core.Common;
using Lafie.Patient.Application.Registry;
using Lafie.Patient.Domain;
using Lafie.Persistence;
using DomainPatient = Lafie.Patient.Domain.Patient;

namespace Lafie.Patient.Infrastructure;

/// <summary>Persistance Dapper du registre patient (schéma `patient`).</summary>
public sealed class PatientRepository(IDbConnectionFactory connectionFactory) : IPatientRepository
{
    private const string Columns = """
        id as "Id", facility_id as "FacilityId", record_number as "RecordNumber",
        family_name as "FamilyName", given_name as "GivenName", other_names as "OtherNames", gender as "Gender",
        birth_date as "BirthDate", birth_date_precision as "BirthDatePrecision", birth_date_estimated as "BirthDateEstimated",
        deceased as "Deceased", deceased_on as "DeceasedOn", phone as "Phone", email as "Email",
        marital_status as "MaritalStatus", blood_group as "BloodGroup", nationality_code as "NationalityCode",
        country_code as "CountryCode", region_code as "RegionCode", prefecture_code as "PrefectureCode",
        commune_code as "CommuneCode", locality as "Locality", address_line as "AddressLine",
        status as "Status", merged_into_id as "MergedIntoId", notes as "Notes", visit_date as "VisitDate",
        created_on_utc as "CreatedOnUtc", updated_on_utc as "UpdatedOnUtc"
        """;

    private const string InsertSql = """
        insert into patient.patients (
            id, facility_id, record_number, family_name, given_name, other_names, gender,
            birth_date, birth_date_precision, birth_date_estimated, deceased, deceased_on, phone, email,
            marital_status, blood_group, nationality_code, country_code, region_code, prefecture_code, commune_code,
            locality, address_line, status, merged_into_id, notes, visit_date, created_on_utc, updated_on_utc)
        values (
            @Id, @FacilityId, @RecordNumber, @FamilyName, @GivenName, @OtherNames, @Gender,
            @BirthDate, @BirthDatePrecision, @BirthDateEstimated, @Deceased, @DeceasedOn, @Phone, @Email,
            @MaritalStatus, @BloodGroup, @NationalityCode, @CountryCode, @RegionCode, @PrefectureCode, @CommuneCode,
            @Locality, @AddressLine, @Status, @MergedIntoId, @Notes, @VisitDate, @CreatedOnUtc, @UpdatedOnUtc)
        """;

    private const string UpdateSql = """
        update patient.patients set
            family_name = @FamilyName, given_name = @GivenName, other_names = @OtherNames, gender = @Gender,
            birth_date = @BirthDate, birth_date_precision = @BirthDatePrecision, birth_date_estimated = @BirthDateEstimated,
            deceased = @Deceased, deceased_on = @DeceasedOn, phone = @Phone, email = @Email,
            marital_status = @MaritalStatus, blood_group = @BloodGroup, nationality_code = @NationalityCode, country_code = @CountryCode,
            region_code = @RegionCode, prefecture_code = @PrefectureCode, commune_code = @CommuneCode,
            locality = @Locality, address_line = @AddressLine, status = @Status, merged_into_id = @MergedIntoId,
            notes = @Notes, visit_date = @VisitDate, updated_on_utc = @UpdatedOnUtc
        where id = @Id
        """;

    private const string IdentifierColumns =
        """id as "Id", system as "System", value as "Value", use as "Use", assigner as "Assigner" """;

    public async Task<string> NextRecordNumberAsync(string prefix, CancellationToken ct = default)
    {
        using var connection = await connectionFactory.OpenConnectionAsync(ct);
        var seq = await connection.ExecuteScalarAsync<long>(new CommandDefinition(
            "select nextval('patient.record_number_seq')", cancellationToken: ct));
        var safePrefix = string.IsNullOrWhiteSpace(prefix) ? "PAT" : prefix.Trim().ToUpperInvariant();
        return $"{safePrefix}-{seq:000000}";
    }

    public async Task AddAsync(DomainPatient patient, IReadOnlyList<PatientIdentifier> identifiers, CancellationToken ct = default)
    {
        using var connection = await connectionFactory.OpenConnectionAsync(ct);
        using var tx = connection.BeginTransaction();

        await connection.ExecuteAsync(new CommandDefinition(InsertSql, ToParams(patient), tx, cancellationToken: ct));
        foreach (var id in identifiers)
            await connection.ExecuteAsync(new CommandDefinition(InsertIdentifierSql, ToIdentifierParams(id), tx, cancellationToken: ct));

        tx.Commit();
    }

    public async Task<PatientDetailDto?> GetByIdAsync(Guid id, CancellationToken ct = default)
    {
        using var connection = await connectionFactory.OpenConnectionAsync(ct);
        var row = await connection.QuerySingleOrDefaultAsync<PatientRow>(new CommandDefinition(
            $"select {Columns} from patient.patients where id = @id", new { id }, cancellationToken: ct));
        if (row is null) return null;

        var identifiers = (await connection.QueryAsync<PatientIdentifierDto>(new CommandDefinition(
            $"select {IdentifierColumns} from patient.patient_identifiers where patient_id = @id order by system", new { id }, cancellationToken: ct))).ToList();

        return new PatientDetailDto
        {
            Id = row.Id, FacilityId = row.FacilityId, RecordNumber = row.RecordNumber,
            FamilyName = row.FamilyName, GivenName = row.GivenName, OtherNames = row.OtherNames, Gender = row.Gender,
            BirthDate = row.BirthDate, BirthDatePrecision = row.BirthDatePrecision, BirthDateEstimated = row.BirthDateEstimated,
            Deceased = row.Deceased, DeceasedOn = row.DeceasedOn, Phone = row.Phone, Email = row.Email,
            MaritalStatus = row.MaritalStatus, BloodGroup = row.BloodGroup, NationalityCode = row.NationalityCode, CountryCode = row.CountryCode,
            RegionCode = row.RegionCode, PrefectureCode = row.PrefectureCode, CommuneCode = row.CommuneCode,
            Locality = row.Locality, AddressLine = row.AddressLine, Status = row.Status, Notes = row.Notes,
            VisitDate = row.VisitDate,
            CreatedOnUtc = row.CreatedOnUtc, UpdatedOnUtc = row.UpdatedOnUtc, Identifiers = identifiers,
        };
    }

    public async Task<DomainPatient?> FindAsync(Guid id, CancellationToken ct = default)
    {
        using var connection = await connectionFactory.OpenConnectionAsync(ct);
        var row = await connection.QuerySingleOrDefaultAsync<PatientRow>(new CommandDefinition(
            $"select {Columns} from patient.patients where id = @id", new { id }, cancellationToken: ct));
        if (row is null) return null;

        return DomainPatient.Rehydrate(p =>
        {
            p.SetId(row.Id);
            p.HydrateCore(row.FacilityId, row.RecordNumber, Enum.Parse<PatientStatus>(row.Status), row.MergedIntoId,
                new DateTimeOffset(row.CreatedOnUtc, TimeSpan.Zero),
                row.UpdatedOnUtc is { } u ? new DateTimeOffset(u, TimeSpan.Zero) : null);
            p.HydrateDemographics(row.FamilyName, row.GivenName, row.OtherNames, Enum.Parse<Gender>(row.Gender),
                row.BirthDate, Enum.Parse<BirthDatePrecision>(row.BirthDatePrecision), row.BirthDateEstimated,
                row.Deceased, row.DeceasedOn, row.Phone, row.Email,
                string.IsNullOrWhiteSpace(row.MaritalStatus) ? null : Enum.Parse<MaritalStatus>(row.MaritalStatus),
                string.IsNullOrWhiteSpace(row.BloodGroup) ? null : Enum.Parse<BloodGroup>(row.BloodGroup),
                row.NationalityCode, row.CountryCode, row.RegionCode, row.PrefectureCode, row.CommuneCode,
                row.Locality, row.AddressLine, row.Notes, row.VisitDate);
        });
    }

    public async Task<PagedResult<PatientDto>> SearchAsync(Guid facilityId, PatientFilter filter, CancellationToken ct = default)
    {
        var where = new StringBuilder("where facility_id = @facilityId");
        var p = new DynamicParameters();
        p.Add("facilityId", facilityId);

        if (!string.IsNullOrWhiteSpace(filter.Search))
        {
            where.Append(" and (family_name ilike @search or given_name ilike @search or record_number ilike @search)");
            p.Add("search", $"%{filter.Search.Trim()}%");
        }
        if (!string.IsNullOrWhiteSpace(filter.Gender))
        {
            where.Append(" and gender = @gender");
            p.Add("gender", filter.Gender.Trim());
        }
        if (!string.IsNullOrWhiteSpace(filter.Status))
        {
            where.Append(" and status = @status");
            p.Add("status", filter.Status.Trim());
        }
        if (!string.IsNullOrWhiteSpace(filter.BloodGroup))
        {
            where.Append(" and blood_group = @bloodGroup");
            p.Add("bloodGroup", filter.BloodGroup.Trim());
        }
        if (filter.Deceased is { } deceased)
        {
            where.Append(" and deceased = @deceased");
            p.Add("deceased", deceased);
        }
        if (AgeBandBounds(filter.AgeBand) is { } band)
        {
            // La tranche est bornée par la date de naissance (âge connu uniquement).
            where.Append(" and birth_date is not null and birth_date <= @ageUpper");
            p.Add("ageUpper", band.Upper);
            if (band.Lower is { } lower)
            {
                where.Append(" and birth_date > @ageLower");
                p.Add("ageLower", lower);
            }
        }
        p.Add("limit", filter.SafePageSize);
        p.Add("offset", filter.Offset);

        const string listColumns = """
            id as "Id", facility_id as "FacilityId", record_number as "RecordNumber",
            family_name as "FamilyName", given_name as "GivenName", other_names as "OtherNames", gender as "Gender",
            birth_date as "BirthDate", birth_date_precision as "BirthDatePrecision", birth_date_estimated as "BirthDateEstimated",
            deceased as "Deceased", deceased_on as "DeceasedOn", phone as "Phone", status as "Status", created_on_utc as "CreatedOnUtc"
            """;

        using var connection = await connectionFactory.OpenConnectionAsync(ct);
        var total = await connection.ExecuteScalarAsync<long>(new CommandDefinition(
            $"select count(*) from patient.patients {where}", p, cancellationToken: ct));
        var items = (await connection.QueryAsync<PatientDto>(new CommandDefinition(
            $"select {listColumns} from patient.patients {where} order by family_name, given_name limit @limit offset @offset",
            p, cancellationToken: ct))).ToList();

        return new PagedResult<PatientDto>(items, filter.SafePage, filter.SafePageSize, total);
    }

    // Traduit une tranche d'âge en bornes de date de naissance : Upper = plus âgé (âge ≥ min), Lower = plus jeune (âge &lt; max).
    private static (DateOnly Upper, DateOnly? Lower)? AgeBandBounds(string? band)
    {
        if (string.IsNullOrWhiteSpace(band)) return null;
        (int Min, int? Max) range = band.Trim() switch
        {
            "0-1" => (0, 1),
            "1-5" => (1, 5),
            "5-18" => (5, 18),
            "18-65" => (18, 65),
            "65+" => (65, null),
            _ => (-1, null),
        };
        if (range.Min < 0) return null;
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var upper = today.AddYears(-range.Min);
        DateOnly? lower = range.Max is { } max ? today.AddYears(-max) : null;
        return (upper, lower);
    }

    public async Task UpdateAsync(DomainPatient patient, CancellationToken ct = default)
    {
        using var connection = await connectionFactory.OpenConnectionAsync(ct);
        await connection.ExecuteAsync(new CommandDefinition(UpdateSql, ToParams(patient), cancellationToken: ct));
    }

    public async Task AddIdentifierAsync(PatientIdentifier identifier, CancellationToken ct = default)
    {
        using var connection = await connectionFactory.OpenConnectionAsync(ct);
        await connection.ExecuteAsync(new CommandDefinition(InsertIdentifierSql, ToIdentifierParams(identifier), cancellationToken: ct));
    }

    public async Task RemoveIdentifierAsync(Guid patientId, Guid identifierId, CancellationToken ct = default)
    {
        using var connection = await connectionFactory.OpenConnectionAsync(ct);
        await connection.ExecuteAsync(new CommandDefinition(
            "delete from patient.patient_identifiers where id = @identifierId and patient_id = @patientId",
            new { identifierId, patientId }, cancellationToken: ct));
    }

    public async Task<bool> IdentifierExistsAsync(Guid facilityId, string system, string value, CancellationToken ct = default)
    {
        const string sql = "select exists(select 1 from patient.patient_identifiers where facility_id = @facilityId and lower(system) = lower(@system) and lower(value) = lower(@value))";
        using var connection = await connectionFactory.OpenConnectionAsync(ct);
        return await connection.ExecuteScalarAsync<bool>(new CommandDefinition(
            sql, new { facilityId, system, value }, cancellationToken: ct));
    }

    private const string InsertIdentifierSql = """
        insert into patient.patient_identifiers (id, patient_id, facility_id, system, value, use, assigner)
        select @Id, @PatientId, p.facility_id, @System, @Value, @Use, @Assigner
        from patient.patients p where p.id = @PatientId
        """;

    private static object ToParams(DomainPatient p) => new
    {
        p.Id, p.FacilityId, p.RecordNumber, p.FamilyName, p.GivenName, p.OtherNames,
        Gender = p.Gender.ToString(), p.BirthDate, BirthDatePrecision = p.BirthDatePrecision.ToString(), p.BirthDateEstimated,
        p.Deceased, p.DeceasedOn, p.Phone, p.Email,
        MaritalStatus = p.MaritalStatus?.ToString(), BloodGroup = p.BloodGroup?.ToString(), p.NationalityCode, p.CountryCode, p.RegionCode, p.PrefectureCode,
        p.CommuneCode, p.Locality, p.AddressLine, Status = p.Status.ToString(), p.MergedIntoId, p.Notes, p.VisitDate,
        p.CreatedOnUtc, p.UpdatedOnUtc,
    };

    private static object ToIdentifierParams(PatientIdentifier i) => new
    {
        i.Id, i.PatientId, i.System, i.Value, Use = i.Use.ToString(), i.Assigner,
    };

    /// <summary>Ligne brute (enums en texte) pour projection/réhydratation.</summary>
    private sealed record PatientRow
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
        public Guid? MergedIntoId { get; init; }
        public string? Notes { get; init; }
        public DateOnly? VisitDate { get; init; }
        public DateTime CreatedOnUtc { get; init; }
        public DateTime? UpdatedOnUtc { get; init; }
    }
}
