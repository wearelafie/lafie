using Lafie.Core.Context;
using Lafie.Patient.Application.Registry;
using Lafie.Web.Authorization;
using Lafie.Web.Context;
using Mediator;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;

namespace Lafie.Patient.Api;

public sealed record IdentifierBody(string System, string Value, string? Use, string? Assigner);

public sealed record RegisterPatientRequest(
    string FamilyName, string GivenName, string? OtherNames, string? Gender,
    DateOnly? BirthDate, string? BirthDatePrecision, bool BirthDateEstimated,
    string? Phone, string? Email, string? MaritalStatus, string? BloodGroup, string? NationalityCode,
    string? CountryCode, string? RegionCode, string? PrefectureCode, string? CommuneCode,
    string? Locality, string? AddressLine, string? Notes, DateOnly? VisitDate, IReadOnlyList<IdentifierBody>? Identifiers)
{
    public PatientDemographicsInput Demographics() => new(
        FamilyName, GivenName, OtherNames, Gender, BirthDate, BirthDatePrecision, BirthDateEstimated,
        Phone, Email, MaritalStatus, BloodGroup, NationalityCode, CountryCode, RegionCode, PrefectureCode, CommuneCode,
        Locality, AddressLine, Notes, VisitDate);
}

public sealed record UpdatePatientRequest(
    string FamilyName, string GivenName, string? OtherNames, string? Gender,
    DateOnly? BirthDate, string? BirthDatePrecision, bool BirthDateEstimated,
    string? Phone, string? Email, string? MaritalStatus, string? BloodGroup, string? NationalityCode,
    string? CountryCode, string? RegionCode, string? PrefectureCode, string? CommuneCode,
    string? Locality, string? AddressLine, string? Notes, DateOnly? VisitDate)
{
    public PatientDemographicsInput Demographics() => new(
        FamilyName, GivenName, OtherNames, Gender, BirthDate, BirthDatePrecision, BirthDateEstimated,
        Phone, Email, MaritalStatus, BloodGroup, NationalityCode, CountryCode, RegionCode, PrefectureCode, CommuneCode,
        Locality, AddressLine, Notes, VisitDate);
}

public sealed record MarkDeceasedRequest(DateOnly? DeceasedOn);
public sealed record SetPatientStatusRequest(bool Active);
public sealed record MergePatientRequest(Guid TargetId);

/// <summary>Endpoints HTTP du registre patient (module Patient).</summary>
public static class PatientEndpoints
{
    public static IEndpointRouteBuilder MapPatientEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var byFacility = endpoints.MapGroup("/facilities/{facilityId:guid}/patients").WithTags("Patient");

        byFacility.MapGet("", async (
            Guid facilityId, string? search, string? gender, string? status, string? bloodGroup, string? ageBand,
            bool? deceased, int? page, int? pageSize,
            IEstablishmentGuard guard, IMediator mediator, CancellationToken ct) =>
        {
            guard.EnsureActiveFacility(facilityId);
            var filter = new PatientFilter(search, gender, status, bloodGroup, ageBand, deceased, page ?? 1, pageSize ?? 20);
            var result = await mediator.Send(new GetPatientsQuery(facilityId, filter), ct);
            return result.IsSuccess ? Results.Ok(result.Value) : Results.BadRequest(new { error = result.Error });
        }).RequirePermission("patient.read");

        byFacility.MapPost("", async (
            Guid facilityId, RegisterPatientRequest r, IEstablishmentGuard guard, IMediator mediator, CancellationToken ct) =>
        {
            guard.EnsureActiveFacility(facilityId);
            var identifiers = (r.Identifiers ?? [])
                .Select(i => new PatientIdentifierInput(i.System, i.Value, i.Use, i.Assigner)).ToList();
            var result = await mediator.Send(new RegisterPatientCommand(facilityId, r.Demographics(), identifiers), ct);
            return result.IsSuccess
                ? Results.Created($"/patients/{result.Value}", new { id = result.Value })
                : Results.BadRequest(new { error = result.Error });
        }).RequirePermission("patient.manage");

        var byId = endpoints.MapGroup("/patients").WithTags("Patient")
            .RequireFacilityScope<IPatientRepository>("id",
                async (repo, id, ct) => (await repo.GetByIdAsync(id, ct))?.FacilityId);

        byId.MapGet("/{id:guid}", async (Guid id, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new GetPatientQuery(id), ct);
            return result.IsSuccess ? Results.Ok(result.Value) : Results.NotFound(new { error = result.Error });
        }).RequirePermission("patient.read");

        byId.MapPut("/{id:guid}", async (Guid id, UpdatePatientRequest r, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new UpdatePatientDemographicsCommand(id, r.Demographics()), ct);
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(new { error = result.Error });
        }).RequirePermission("patient.manage");

        byId.MapPost("/{id:guid}/identifiers", async (Guid id, IdentifierBody b, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new AddPatientIdentifierCommand(id, new PatientIdentifierInput(b.System, b.Value, b.Use, b.Assigner)), ct);
            return result.IsSuccess
                ? Results.Created($"/patients/{id}/identifiers/{result.Value}", new { id = result.Value })
                : Results.BadRequest(new { error = result.Error });
        }).RequirePermission("patient.manage");

        byId.MapDelete("/{id:guid}/identifiers/{identifierId:guid}", async (Guid id, Guid identifierId, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new RemovePatientIdentifierCommand(id, identifierId), ct);
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(new { error = result.Error });
        }).RequirePermission("patient.manage");

        byId.MapPost("/{id:guid}/deceased", async (Guid id, MarkDeceasedRequest r, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new MarkPatientDeceasedCommand(id, r.DeceasedOn), ct);
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(new { error = result.Error });
        }).RequirePermission("patient.manage");

        byId.MapPost("/{id:guid}/status", async (Guid id, SetPatientStatusRequest r, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new SetPatientStatusCommand(id, r.Active), ct);
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(new { error = result.Error });
        }).RequirePermission("patient.manage");

        byId.MapPost("/{id:guid}/merge", async (Guid id, MergePatientRequest r, IMediator mediator, CancellationToken ct) =>
        {
            var result = await mediator.Send(new MergePatientsCommand(id, r.TargetId), ct);
            return result.IsSuccess ? Results.NoContent() : Results.BadRequest(new { error = result.Error });
        }).RequirePermission("patient.manage");

        return endpoints;
    }
}
