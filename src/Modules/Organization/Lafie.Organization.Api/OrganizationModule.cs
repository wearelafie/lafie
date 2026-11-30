using Lafie.Organization.Application;
using Lafie.Organization.Application.Buildings;
using Lafie.Organization.Application.CareUnits;
using Lafie.Organization.Application.Equipment;
using Lafie.Organization.Application.Equipment.Dashboard;
using Lafie.Organization.Application.Equipment.Maintenance;
using Lafie.Organization.Application.Equipment.Movements;
using Lafie.Organization.Application.Equipment.Reports;
using Lafie.Organization.Application.Floors;
using Lafie.Organization.Application.Hygiene.Cleaning;
using Lafie.Organization.Application.Maintenance.Tickets;
using Lafie.Organization.Application.References;
using Lafie.Organization.Application.Services;
using Lafie.Organization.Application.Spaces;
using Lafie.Organization.Application.Sterilization.Cycles;
using Lafie.Organization.Application.Sterilization.Sets;
using Lafie.Organization.Application.Waste.Collections;
using Lafie.Organization.Application.Waste.Slips;
using Lafie.Organization.Infrastructure;
using Microsoft.Extensions.DependencyInjection;

namespace Lafie.Organization.Api;

/// <summary>Point d'entrée DI du module Organization.</summary>
public static class OrganizationModule
{
    public static IServiceCollection AddOrganizationModule(this IServiceCollection services)
    {
        services.AddScoped<IOrganizationRepository, OrganizationRepository>();
        services.AddScoped<IBuildingRepository, BuildingRepository>();
        services.AddScoped<IFloorRepository, FloorRepository>();
        services.AddScoped<ISpaceRepository, SpaceRepository>();
        services.AddScoped<IServiceRepository, ServiceRepository>();
        services.AddScoped<ICareUnitRepository, CareUnitRepository>();
        services.AddScoped<IEquipmentRepository, EquipmentRepository>();
        services.AddScoped<IEquipmentMovementRepository, EquipmentMovementRepository>();
        services.AddScoped<IEquipmentMaintenanceRepository, EquipmentMaintenanceRepository>();
        services.AddScoped<IEquipmentDashboardRepository, EquipmentDashboardRepository>();
        services.AddScoped<IEquipmentReportsRepository, EquipmentReportsRepository>();
        services.AddScoped<IReferenceDataRepository, ReferenceDataRepository>();
        services.AddScoped<IMaintenanceTicketRepository, MaintenanceTicketRepository>();
        services.AddScoped<ICleaningTaskRepository, CleaningTaskRepository>();
        services.AddScoped<IInstrumentSetRepository, InstrumentSetRepository>();
        services.AddScoped<ISterilizationCycleRepository, SterilizationCycleRepository>();
        services.AddScoped<IWasteCollectionRepository, WasteCollectionRepository>();
        services.AddScoped<IWasteSlipRepository, WasteSlipRepository>();
        services.AddScoped<Lafie.Shared.IPatientRecordPrefixProvider, PatientRecordPrefixProvider>();
        return services;
    }
}
