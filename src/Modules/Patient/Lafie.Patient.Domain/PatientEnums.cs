namespace Lafie.Patient.Domain;

/// <summary>Genre administratif (aligné FHIR administrative-gender).</summary>
public enum Gender { Unknown, Male, Female, Other }

/// <summary>Précision de la date de naissance (contexte où le jour exact est souvent inconnu).</summary>
public enum BirthDatePrecision { Day, Month, Year }

/// <summary>Situation maritale (aligné FHIR marital-status, sous-ensemble utile).</summary>
public enum MaritalStatus { Unknown, Single, Married, Widowed, Divorced, Separated, Partner }

/// <summary>Groupe sanguin ABO/Rhésus (optionnel ; null = non renseigné).</summary>
public enum BloodGroup { APos, ANeg, BPos, BNeg, ABPos, ABNeg, OPos, ONeg }

/// <summary>Cycle de vie d'un dossier patient. Merged est réservé au dédoublonnage (phase ultérieure).</summary>
public enum PatientStatus { Active, Inactive, Merged }

/// <summary>Nature d'un identifiant patient (aligné FHIR identifier-use).</summary>
public enum IdentifierUse { Official, Secondary, Temp }
