using Lafie.Patient.Application.Registry;
using Lafie.Patient.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace Lafie.Patient.Api;

/// <summary>Point d'entrée DI du module Patient (registre / MPI).</summary>
public static class PatientModule
{
    public static IServiceCollection AddPatientModule(this IServiceCollection services)
    {
        services.AddScoped<IPatientRepository, PatientRepository>();
        services.AddScoped<Lafie.Shared.IPatientDirectory, PatientDirectory>();
        return services;
    }
}
