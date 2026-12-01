using Lafie.Core.Common;
using Lafie.Core.Exceptions;
using Lafie.Patient.Domain;
using Lafie.Shared;
using Mediator;
using DomainPatient = Lafie.Patient.Domain.Patient;

namespace Lafie.Patient.Application.Registry;

/// <summary>Données démographiques transmises par l'API (chaînes pour les enums).</summary>
public sealed record PatientDemographicsInput(
    string FamilyName, string GivenName, string? OtherNames, string? Gender,
    DateOnly? BirthDate, string? BirthDatePrecision, bool BirthDateEstimated,
    string? Phone, string? Email, string? MaritalStatus, string? BloodGroup, string? NationalityCode,
    string? CountryCode, string? RegionCode, string? PrefectureCode, string? CommuneCode,
    string? Locality, string? AddressLine, string? Notes, DateOnly? VisitDate)
{
    public Result<DomainPatient.Demographics> ToDemographics()
    {
        var gender = ParseEnum<Gender>(Gender) ?? Domain.Gender.Unknown;
        var precision = ParseEnum<BirthDatePrecision>(BirthDatePrecision) ?? Domain.BirthDatePrecision.Day;
        MaritalStatus? marital = string.IsNullOrWhiteSpace(MaritalStatus) ? null : ParseEnum<MaritalStatus>(MaritalStatus);
        if (!string.IsNullOrWhiteSpace(MaritalStatus) && marital is null)
            return Result.Failure<DomainPatient.Demographics>($"Situation maritale inconnue : « {MaritalStatus} ».");
        BloodGroup? bloodGroup = string.IsNullOrWhiteSpace(BloodGroup) ? null : ParseEnum<BloodGroup>(BloodGroup);
        if (!string.IsNullOrWhiteSpace(BloodGroup) && bloodGroup is null)
            return Result.Failure<DomainPatient.Demographics>($"Groupe sanguin inconnu : « {BloodGroup} ».");

        return Result.Success(new DomainPatient.Demographics(
            FamilyName, GivenName, OtherNames, gender, BirthDate, precision, BirthDateEstimated,
            Phone, Email, marital, bloodGroup, NationalityCode, CountryCode, RegionCode, PrefectureCode, CommuneCode,
            Locality, AddressLine, Notes, VisitDate));
    }

    private static T? ParseEnum<T>(string? value) where T : struct, Enum
        => Enum.TryParse<T>(value, ignoreCase: true, out var parsed) ? parsed : null;
}

/// <summary>Enregistre un nouveau dossier patient avec ses identifiants ; génère le NDP.</summary>
public sealed record RegisterPatientCommand(
    Guid FacilityId, PatientDemographicsInput Demographics, IReadOnlyList<PatientIdentifierInput> Identifiers)
    : IRequest<Result<Guid>>;

public sealed class RegisterPatientHandler(IPatientRepository patients, IPatientRecordPrefixProvider prefixes)
    : IRequestHandler<RegisterPatientCommand, Result<Guid>>
{
    public async ValueTask<Result<Guid>> Handle(RegisterPatientCommand command, CancellationToken cancellationToken)
    {
        var demo = command.Demographics.ToDemographics();
        if (demo.IsFailure) return Result.Failure<Guid>(demo.Error!);

        var prefix = await prefixes.GetPrefixAsync(command.FacilityId, cancellationToken);
        var recordNumber = await patients.NextRecordNumberAsync(prefix, cancellationToken);

        var created = DomainPatient.Create(command.FacilityId, recordNumber, demo.Value);
        if (created.IsFailure) return Result.Failure<Guid>(created.Error!);
        var patient = created.Value;

        var identifiers = new List<PatientIdentifier>();
        foreach (var input in command.Identifiers ?? [])
        {
            var use = Enum.TryParse<IdentifierUse>(input.Use, ignoreCase: true, out var u) ? u : IdentifierUse.Official;
            if (await patients.IdentifierExistsAsync(command.FacilityId, input.System.Trim(), input.Value.Trim(), cancellationToken))
                return Result.Failure<Guid>($"Un patient porte déjà l'identifiant « {input.Value} » ({input.System}).");

            var id = PatientIdentifier.Create(patient.Id, input.System, input.Value, use, input.Assigner);
            if (id.IsFailure) return Result.Failure<Guid>(id.Error!);
            identifiers.Add(id.Value);
        }

        await patients.AddAsync(patient, identifiers, cancellationToken);
        return Result.Success(patient.Id);
    }
}

/// <summary>Met à jour la démographie d'un patient.</summary>
public sealed record UpdatePatientDemographicsCommand(Guid Id, PatientDemographicsInput Demographics) : IRequest<Result>;

public sealed class UpdatePatientDemographicsHandler(IPatientRepository patients)
    : IRequestHandler<UpdatePatientDemographicsCommand, Result>
{
    public async ValueTask<Result> Handle(UpdatePatientDemographicsCommand command, CancellationToken cancellationToken)
    {
        var patient = await patients.FindAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException($"Patient {command.Id} introuvable.");

        var demo = command.Demographics.ToDemographics();
        if (demo.IsFailure) return Result.Failure(demo.Error!);

        var result = patient.EditDemographics(demo.Value);
        if (result.IsFailure) return result;

        await patients.UpdateAsync(patient, cancellationToken);
        return Result.Success();
    }
}

/// <summary>Ajoute un identifiant national à un patient.</summary>
public sealed record AddPatientIdentifierCommand(Guid PatientId, PatientIdentifierInput Identifier) : IRequest<Result<Guid>>;

public sealed class AddPatientIdentifierHandler(IPatientRepository patients)
    : IRequestHandler<AddPatientIdentifierCommand, Result<Guid>>
{
    public async ValueTask<Result<Guid>> Handle(AddPatientIdentifierCommand command, CancellationToken cancellationToken)
    {
        var patient = await patients.FindAsync(command.PatientId, cancellationToken)
            ?? throw new NotFoundException($"Patient {command.PatientId} introuvable.");

        var use = Enum.TryParse<IdentifierUse>(command.Identifier.Use, ignoreCase: true, out var u) ? u : IdentifierUse.Official;
        if (await patients.IdentifierExistsAsync(patient.FacilityId, command.Identifier.System.Trim(), command.Identifier.Value.Trim(), cancellationToken))
            return Result.Failure<Guid>($"Un patient porte déjà l'identifiant « {command.Identifier.Value} » ({command.Identifier.System}).");

        var id = PatientIdentifier.Create(patient.Id, command.Identifier.System, command.Identifier.Value, use, command.Identifier.Assigner);
        if (id.IsFailure) return Result.Failure<Guid>(id.Error!);

        await patients.AddIdentifierAsync(id.Value, cancellationToken);
        return Result.Success(id.Value.Id);
    }
}

/// <summary>Retire un identifiant d'un patient.</summary>
public sealed record RemovePatientIdentifierCommand(Guid PatientId, Guid IdentifierId) : IRequest<Result>;

public sealed class RemovePatientIdentifierHandler(IPatientRepository patients)
    : IRequestHandler<RemovePatientIdentifierCommand, Result>
{
    public async ValueTask<Result> Handle(RemovePatientIdentifierCommand command, CancellationToken cancellationToken)
    {
        await patients.RemoveIdentifierAsync(command.PatientId, command.IdentifierId, cancellationToken);
        return Result.Success();
    }
}

/// <summary>Fusionne un dossier doublon (source) dans un dossier conservé (cible).</summary>
public sealed record MergePatientsCommand(Guid SourceId, Guid TargetId) : IRequest<Result>;

public sealed class MergePatientsHandler(IPatientRepository patients)
    : IRequestHandler<MergePatientsCommand, Result>
{
    public async ValueTask<Result> Handle(MergePatientsCommand command, CancellationToken cancellationToken)
    {
        if (command.SourceId == command.TargetId)
            return Result.Failure("La source et la cible doivent être deux dossiers distincts.");

        var source = await patients.FindAsync(command.SourceId, cancellationToken)
            ?? throw new NotFoundException($"Patient source {command.SourceId} introuvable.");
        var sourceDetail = await patients.GetByIdAsync(command.SourceId, cancellationToken)
            ?? throw new NotFoundException($"Patient source {command.SourceId} introuvable.");
        var target = await patients.GetByIdAsync(command.TargetId, cancellationToken);
        if (target is null) return Result.Failure("Dossier cible introuvable.");

        // La cible doit appartenir au même établissement que la source (déjà bornée au tenant par l'endpoint).
        if (source.FacilityId != target.FacilityId)
            return Result.Failure("Les deux dossiers appartiennent à des établissements différents.");
        if (target.Status == nameof(PatientStatus.Merged))
            return Result.Failure("La cible est elle-même un dossier fusionné.");

        // Déplacement des identifiants : retirés de la source, rattachés à la cible en évitant les doublons.
        foreach (var id in sourceDetail.Identifiers)
        {
            await patients.RemoveIdentifierAsync(source.Id, id.Id, cancellationToken);
            if (await patients.IdentifierExistsAsync(target.FacilityId, id.System.Trim(), id.Value.Trim(), cancellationToken))
                continue;
            var use = Enum.TryParse<IdentifierUse>(id.Use, ignoreCase: true, out var u) ? u : IdentifierUse.Official;
            var moved = PatientIdentifier.Create(target.Id, id.System, id.Value, use, id.Assigner);
            if (moved.IsFailure) return Result.Failure(moved.Error!);
            await patients.AddIdentifierAsync(moved.Value, cancellationToken);
        }

        var merged = source.MergeInto(target.Id);
        if (merged.IsFailure) return merged;

        await patients.UpdateAsync(source, cancellationToken);
        return Result.Success();
    }
}

/// <summary>Marque un patient comme décédé.</summary>
public sealed record MarkPatientDeceasedCommand(Guid Id, DateOnly? DeceasedOn) : IRequest<Result>;

public sealed class MarkPatientDeceasedHandler(IPatientRepository patients)
    : IRequestHandler<MarkPatientDeceasedCommand, Result>
{
    public async ValueTask<Result> Handle(MarkPatientDeceasedCommand command, CancellationToken cancellationToken)
    {
        var patient = await patients.FindAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException($"Patient {command.Id} introuvable.");

        var result = patient.MarkDeceased(command.DeceasedOn);
        if (result.IsFailure) return result;

        await patients.UpdateAsync(patient, cancellationToken);
        return Result.Success();
    }
}

/// <summary>Active/désactive un dossier patient.</summary>
public sealed record SetPatientStatusCommand(Guid Id, bool Active) : IRequest<Result>;

public sealed class SetPatientStatusHandler(IPatientRepository patients)
    : IRequestHandler<SetPatientStatusCommand, Result>
{
    public async ValueTask<Result> Handle(SetPatientStatusCommand command, CancellationToken cancellationToken)
    {
        var patient = await patients.FindAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException($"Patient {command.Id} introuvable.");

        patient.SetStatus(command.Active);
        await patients.UpdateAsync(patient, cancellationToken);
        return Result.Success();
    }
}
