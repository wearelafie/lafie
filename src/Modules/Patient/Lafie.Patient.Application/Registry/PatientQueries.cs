using Lafie.Core.Common;
using Mediator;

namespace Lafie.Patient.Application.Registry;

/// <summary>Liste paginée des patients d'un établissement.</summary>
public sealed record GetPatientsQuery(Guid FacilityId, PatientFilter Filter) : IRequest<Result<PagedResult<PatientDto>>>;

public sealed class GetPatientsHandler(IPatientRepository patients)
    : IRequestHandler<GetPatientsQuery, Result<PagedResult<PatientDto>>>
{
    public async ValueTask<Result<PagedResult<PatientDto>>> Handle(GetPatientsQuery query, CancellationToken cancellationToken)
        => Result.Success(await patients.SearchAsync(query.FacilityId, query.Filter, cancellationToken));
}

/// <summary>Détail d'un patient (démographie + identifiants).</summary>
public sealed record GetPatientQuery(Guid Id) : IRequest<Result<PatientDetailDto>>;

public sealed class GetPatientHandler(IPatientRepository patients)
    : IRequestHandler<GetPatientQuery, Result<PatientDetailDto>>
{
    public async ValueTask<Result<PatientDetailDto>> Handle(GetPatientQuery query, CancellationToken cancellationToken)
    {
        var dto = await patients.GetByIdAsync(query.Id, cancellationToken);
        return dto is null ? Result.Failure<PatientDetailDto>("Patient introuvable.") : Result.Success(dto);
    }
}
