export const CATEGORY_ROUTING: Record<string, string> = {
  POTHOLES: "roads_and_potholes",
  ROAD_DAMAGE: "roads_and_potholes",
  STREETLIGHT: "streetlights",
  GARBAGE: "garbage_and_sanitation",
  ILLEGAL_DUMPING: "garbage_and_sanitation",
  WATER_LEAKAGE: "water_supply_and_sewerage",
  DRAINAGE_SEWAGE: "drainage_and_flooding",
  FLOODING: "drainage_and_flooding",
  TRAFFIC_SIGNAL: "traffic_signals_and_signage",
  ENCROACHMENT: "illegal_construction_and_encroachments",
  BUILDING: "illegal_construction_and_encroachments",
  STRAY_ANIMALS: "stray_animals",
  OTHER: "roads_and_potholes",
};

export const WING_LABELS: Record<string, string> = {
  water_supply_and_sewerage: "Water Supply and Sewerage",
  electricity_and_power: "Electricity and Power",
  roads_and_potholes: "Engineering Wing",
  streetlights: "Electrical and Street Lighting Wing",
  garbage_and_sanitation: "Sanitation Wing",
  drainage_and_flooding: "Storm Water Drainage Wing",
  illegal_construction_and_encroachments:
    "Town Planning and Enforcement Wing",
  parks_and_greenery: "Parks and Greenery Wing",
  public_health_and_mosquito_control: "Public Health Wing",
  stray_animals: "Veterinary Wing",
  traffic_signals_and_signage: "Traffic Police",
};

export function routingDepartmentForCategory(category: string): string {
  return CATEGORY_ROUTING[category.toUpperCase()] ?? "roads_and_potholes";
}

export function wingLabelForDepartment(departmentKey: string): string {
  return WING_LABELS[departmentKey] ?? departmentKey;
}
