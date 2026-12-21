import React, {useCallback, useState} from 'react';

import {
  ActivityIndicator,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  LocalizedText as Text,
  LocalizedTextInput as TextInput,
} from 'super-app-showcase-sdk';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';
import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons/static';

import {getFarms, type Farm} from '../services/farmApi';
import {
  createActivity,
  createCrop,
  createHarvest,
  getActivities,
  getCrops,
  getCropName,
  getFarmId,
  getFarmName,
  getHarvests,
  type Crop,
  type FarmActivity,
  type Harvest,
} from '../services/productionApi';
import {colors} from '../theme';

type Section = 'crops' | 'harvests' | 'activities';
const cropStages = [
  'Land Prep',
  'Germination / Planting',
  'Vegetative Growth',
  'Flowering & Fruiting',
  'Maturity / Ripening',
  'Harvest Ready',
];
const activityTypes = [
  'Planting',
  'Weeding',
  'Fertilizer Application',
  'Pest Spraying',
  'Pruning / Desuckering',
  'Irrigation',
  'Harvesting',
  'Land Clearing',
];
const harvestUnits = [
  'Kilograms (kg)',
  '90kg Bags',
  'Bunches',
  'Crates',
  'Sacks',
];
const today = () => new Date().toISOString().slice(0, 10);
const formatUGX = (amount: number) =>
  `UGX ${new Intl.NumberFormat('en-UG', {maximumFractionDigits: 0}).format(amount)}`;

const ProductionScreen = ({
  initialSection,
}: {
  initialSection?: 'crops' | 'harvests';
}) => {
  const [section, setSection] = useState<Section>(initialSection ?? 'crops');
  const [farms, setFarms] = useState<Farm[]>([]);
  const [crops, setCrops] = useState<Crop[]>([]);
  const [harvests, setHarvests] = useState<Harvest[]>([]);
  const [activities, setActivities] = useState<FarmActivity[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [selectedCropId, setSelectedCropId] = useState('');
  const [cropName, setCropName] = useState('');
  const [variety, setVariety] = useState('');
  const [plantDate, setPlantDate] = useState(today());
  const [expectedHarvestDate, setExpectedHarvestDate] = useState('');
  const [areaAcres, setAreaAcres] = useState('');
  const [stage, setStage] = useState(cropStages[1]);
  const [activityType, setActivityType] = useState(activityTypes[0]);
  const [activityTitle, setActivityTitle] = useState('');
  const [activityDate, setActivityDate] = useState(today());
  const [laborCount, setLaborCount] = useState('0');
  const [laborCost, setLaborCost] = useState('0');
  const [inputCost, setInputCost] = useState('0');
  const [activityNotes, setActivityNotes] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState(harvestUnits[0]);
  const [weightKg, setWeightKg] = useState('');
  const [pricePerUnit, setPricePerUnit] = useState('0');
  const [harvestDate, setHarvestDate] = useState(today());
  const [storageLocation, setStorageLocation] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setMessage('');
    try {
      const [farmList, cropList, harvestList, activityList] = await Promise.all(
        [getFarms(), getCrops(), getHarvests(), getActivities()],
      );
      setFarms(farmList);
      setCrops(cropList);
      setHarvests(harvestList);
      setActivities(activityList);
      setSelectedFarmId(current => current || farmList[0]?._id || '');
      setSelectedCropId(current => current || cropList[0]?._id || '');
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Farm records could not be loaded.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const submit = async () => {
    setBusy(true);
    setMessage('');
    try {
      if (section === 'crops') {
        if (
          !selectedFarmId ||
          !cropName.trim() ||
          !plantDate ||
          !areaAcres.trim()
        ) {
          throw new Error(
            'Choose a farm and enter crop, planting date, and area.',
          );
        }
        const area = Number(areaAcres);
        if (!Number.isFinite(area) || area <= 0) {
          throw new Error('Crop area must be a positive number of acres.');
        }
        const created = await createCrop({
          farmId: selectedFarmId,
          cropType: cropName.trim(),
          variety: variety.trim(),
          plantedDate: plantDate,
          ...(expectedHarvestDate ? {expectedHarvestDate} : {}),
          areaAcres: area,
          stage,
        });
        setCrops(current => [created, ...current]);
        setCropName('');
        setVariety('');
        setAreaAcres('');
        setMessage('Crop batch saved to your farm.');
      } else if (section === 'activities') {
        if (!selectedFarmId || !activityTitle.trim() || !activityDate) {
          throw new Error(
            'Choose a farm and enter an activity title and date.',
          );
        }
        const created = await createActivity({
          farmId: selectedFarmId,
          ...(selectedCropId ? {cropId: selectedCropId} : {}),
          type: activityType,
          title: activityTitle.trim(),
          date: activityDate,
          laborCount: Number(laborCount),
          laborCostUGX: Number(laborCost),
          inputCostUGX: Number(inputCost),
          notes: activityNotes.trim(),
        });
        setActivities(current => [created, ...current]);
        setActivityTitle('');
        setActivityNotes('');
        setMessage('Farm activity saved.');
      } else {
        const selectedCrop = crops.find(crop => crop._id === selectedCropId);
        if (
          !selectedCrop ||
          !quantity.trim() ||
          !harvestDate ||
          !weightKg.trim()
        ) {
          throw new Error(
            'Choose a crop and enter harvest date, quantity, and weight.',
          );
        }
        const count = Number(quantity);
        const weight = Number(weightKg);
        const price = Number(pricePerUnit);
        if (
          !Number.isFinite(count) ||
          count <= 0 ||
          !Number.isFinite(weight) ||
          weight < 0 ||
          !Number.isFinite(price) ||
          price < 0
        ) {
          throw new Error(
            'Enter valid harvest quantity, weight and price values.',
          );
        }
        const created = await createHarvest({
          farmId: getFarmId(selectedCrop.farmId),
          cropId: selectedCrop._id,
          harvestDate,
          quantity: count,
          unit,
          totalWeightKg: weight,
          estimatedPricePerUnitUGX: price,
          storageLocation: storageLocation.trim(),
        });
        setHarvests(current => [created, ...current]);
        setQuantity('');
        setWeightKg('');
        setStorageLocation('');
        setMessage('Harvest saved to your farm records.');
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Record could not be saved.',
      );
    } finally {
      setBusy(false);
    }
  };

  const currentCrops = crops.filter(
    crop => !selectedFarmId || getFarmId(crop.farmId) === selectedFarmId,
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          Platform.OS === 'web' && styles.webContent,
        ]}
        keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <Icon name="sprout" size={25} color={colors.primary} />
          </View>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>Farm records</Text>
            <Text style={styles.subtitle}>
              Crop, field activity and harvest records sync to your account.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh farm records"
            onPress={refresh}
            style={styles.refreshButton}>
            <Icon name="refresh" size={21} color={colors.primary} />
          </Pressable>
        </View>

        <View style={styles.segmentRow}>
          {(['crops', 'harvests', 'activities'] as const).map(item => (
            <SegmentButton
              key={item}
              label={
                item === 'crops'
                  ? 'Crops'
                  : item === 'harvests'
                    ? 'Harvests'
                    : 'Activities'
              }
              selected={section === item}
              onPress={() => {
                setSection(item);
                setMessage('');
              }}
            />
          ))}
        </View>

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>Loading farm records…</Text>
          </View>
        ) : farms.length === 0 ? (
          <EmptyCard
            title="Add a farm first"
            body="Farm production records are linked to your farm. Create a farm before adding crops or harvests."
          />
        ) : (
          <>
            <View style={styles.formCard}>
              <Text style={styles.cardTitle}>
                {section === 'crops'
                  ? 'Register a crop batch'
                  : section === 'harvests'
                    ? 'Record a harvest'
                    : 'Record farm activity'}
              </Text>

              {section !== 'harvests' ? (
                <SelectionList
                  label="Farm"
                  items={farms.map(farm => ({id: farm._id, label: farm.name}))}
                  selectedId={selectedFarmId}
                  onSelect={setSelectedFarmId}
                />
              ) : (
                <SelectionList
                  label="Crop batch"
                  items={crops.map(crop => ({
                    id: crop._id,
                    label: `${crop.cropType} · ${getFarmName(crop.farmId)}`,
                  }))}
                  selectedId={selectedCropId}
                  onSelect={setSelectedCropId}
                />
              )}

              {section === 'crops' ? (
                <>
                  <Field
                    label="Crop"
                    value={cropName}
                    onChangeText={setCropName}
                    placeholder="e.g. Robusta coffee"
                  />
                  <Field
                    label="Variety"
                    value={variety}
                    onChangeText={setVariety}
                    placeholder="Optional variety"
                  />
                  <Field
                    label="Planting date"
                    value={plantDate}
                    onChangeText={setPlantDate}
                    placeholder="YYYY-MM-DD"
                  />
                  <Field
                    label="Expected harvest date"
                    value={expectedHarvestDate}
                    onChangeText={setExpectedHarvestDate}
                    placeholder="Optional · YYYY-MM-DD"
                  />
                  <Field
                    label="Cultivated area (acres)"
                    value={areaAcres}
                    onChangeText={setAreaAcres}
                    placeholder="e.g. 2.5"
                    keyboardType="decimal-pad"
                  />
                  <ChoiceRow
                    choices={cropStages}
                    value={stage}
                    onChange={setStage}
                  />
                </>
              ) : section === 'activities' ? (
                <>
                  <SelectionList
                    label="Crop (optional)"
                    items={[
                      {id: '', label: 'Whole farm'},
                      ...currentCrops.map(crop => ({
                        id: crop._id,
                        label: crop.cropType,
                      })),
                    ]}
                    selectedId={selectedCropId}
                    onSelect={setSelectedCropId}
                  />
                  <ChoiceRow
                    choices={activityTypes}
                    value={activityType}
                    onChange={setActivityType}
                  />
                  <Field
                    label="Activity title"
                    value={activityTitle}
                    onChangeText={setActivityTitle}
                    placeholder="e.g. First weeding"
                  />
                  <Field
                    label="Date"
                    value={activityDate}
                    onChangeText={setActivityDate}
                    placeholder="YYYY-MM-DD"
                  />
                  <View style={styles.fieldRow}>
                    <Field
                      label="Workers"
                      value={laborCount}
                      onChangeText={setLaborCount}
                      placeholder="0"
                      keyboardType="decimal-pad"
                    />
                    <Field
                      label="Labor cost (UGX)"
                      value={laborCost}
                      onChangeText={setLaborCost}
                      placeholder="0"
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <Field
                    label="Input cost (UGX)"
                    value={inputCost}
                    onChangeText={setInputCost}
                    placeholder="0"
                    keyboardType="decimal-pad"
                  />
                  <Field
                    label="Notes"
                    value={activityNotes}
                    onChangeText={setActivityNotes}
                    placeholder="Optional notes"
                  />
                </>
              ) : (
                <>
                  {crops.length === 0 ? (
                    <Text style={styles.formHint}>
                      Register a crop batch before recording its harvest.
                    </Text>
                  ) : (
                    <>
                      <Field
                        label="Harvest date"
                        value={harvestDate}
                        onChangeText={setHarvestDate}
                        placeholder="YYYY-MM-DD"
                      />
                      <View style={styles.fieldRow}>
                        <Field
                          label={`Quantity (${unit})`}
                          value={quantity}
                          onChangeText={setQuantity}
                          placeholder="e.g. 50"
                          keyboardType="decimal-pad"
                        />
                        <Field
                          label="Total weight (kg)"
                          value={weightKg}
                          onChangeText={setWeightKg}
                          placeholder="e.g. 100"
                          keyboardType="decimal-pad"
                        />
                      </View>
                      <ChoiceRow
                        choices={harvestUnits}
                        value={unit}
                        onChange={setUnit}
                      />
                      <Field
                        label="Estimated price per unit (UGX)"
                        value={pricePerUnit}
                        onChangeText={setPricePerUnit}
                        placeholder="0"
                        keyboardType="decimal-pad"
                      />
                      <Field
                        label="Storage location"
                        value={storageLocation}
                        onChangeText={setStorageLocation}
                        placeholder="Optional"
                      />
                    </>
                  )}
                </>
              )}
              <PrimaryButton
                label="Save to farm account"
                saving={busy}
                onPress={submit}
              />
            </View>

            <Text style={styles.listHeading}>
              {section === 'crops'
                ? `Crop batches (${crops.length})`
                : section === 'harvests'
                  ? `Harvests (${harvests.length})`
                  : `Activities (${activities.length})`}
            </Text>
            {section === 'crops'
              ? crops.map(crop => (
                  <RecordCard
                    key={crop._id}
                    title={crop.cropType}
                    subtitle={`${getFarmName(crop.farmId)}${crop.variety ? ` · ${crop.variety}` : ''}`}
                    details={`${crop.stage} · ${crop.areaAcres} acres · planted ${crop.plantedDate.slice(0, 10)}`}
                    icon="sprout"
                  />
                ))
              : section === 'harvests'
                ? harvests.map(harvest => (
                    <RecordCard
                      key={harvest._id}
                      title={getCropName(harvest.cropId)}
                      subtitle={`${getFarmName(harvest.farmId)} · ${harvest.harvestDate.slice(0, 10)}`}
                      details={`${harvest.quantity} ${harvest.unit} · ${harvest.totalWeightKg} kg · ${formatUGX(harvest.totalEstimatedValueUGX)}`}
                      icon="basket-outline"
                    />
                  ))
                : activities.map(activity => (
                    <RecordCard
                      key={activity._id}
                      title={activity.title}
                      subtitle={`${activity.type} · ${getFarmName(activity.farmId)} · ${activity.date.slice(0, 10)}`}
                      details={`${activity.status} · labor ${formatUGX(activity.laborCostUGX)} · inputs ${formatUGX(activity.inputCostUGX)}`}
                      icon="clipboard-text-outline"
                    />
                  ))}
            {((section === 'crops' && crops.length === 0) ||
              (section === 'harvests' && harvests.length === 0) ||
              (section === 'activities' && activities.length === 0)) && (
              <EmptyCard
                title="No records yet"
                body="Saved records will appear here and remain linked to your account."
              />
            )}
          </>
        )}

        {message ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[
              styles.message,
              message.includes('saved') ? styles.successMessage : null,
            ]}>
            {message}
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

const Field = ({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'decimal-pad';
}) => (
  <View style={styles.flexField}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.secondaryText}
      keyboardType={keyboardType}
      style={styles.input}
      maxLength={150}
    />
  </View>
);

const SegmentButton = ({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{selected}}
    onPress={onPress}
    style={[styles.segment, selected && styles.segmentSelected]}>
    <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
      {label}
    </Text>
  </Pressable>
);

const SelectionList = ({
  label,
  items,
  selectedId,
  onSelect,
}: {
  label: string;
  items: Array<{id: string; label: string}>;
  selectedId: string;
  onSelect: (id: string) => void;
}) => (
  <View>
    <Text style={styles.fieldLabel}>{label}</Text>
    {items.length === 0 ? (
      <Text style={styles.formHint}>No options available yet.</Text>
    ) : (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.choiceRow}>
        {items.map(item => {
          const selected = item.id === selectedId;
          return (
            <Pressable
              key={item.id || 'none'}
              accessibilityRole="button"
              accessibilityState={{selected}}
              onPress={() => onSelect(item.id)}
              style={[styles.choice, selected && styles.choiceSelected]}>
              <Text
                style={[
                  styles.choiceText,
                  selected && styles.choiceTextSelected,
                ]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    )}
  </View>
);

const ChoiceRow = ({
  choices,
  value,
  onChange,
}: {
  choices: string[];
  value: string;
  onChange: (choice: string) => void;
}) => (
  <View>
    <Text style={styles.fieldLabel}>Select</Text>
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.choiceRow}>
      {choices.map(choice => {
        const selected = choice === value;
        return (
          <Pressable
            key={choice}
            accessibilityRole="button"
            accessibilityState={{selected}}
            onPress={() => onChange(choice)}
            style={[styles.choice, selected && styles.choiceSelected]}>
            <Text
              style={[
                styles.choiceText,
                selected && styles.choiceTextSelected,
              ]}>
              {choice}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  </View>
);

const PrimaryButton = ({
  label,
  saving,
  onPress,
}: {
  label: string;
  saving: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    disabled={saving}
    style={[styles.primaryButton, saving && styles.disabledButton]}>
    {saving ? (
      <ActivityIndicator color={colors.onPrimary} />
    ) : (
      <Text style={styles.primaryButtonText}>{label}</Text>
    )}
  </Pressable>
);

const RecordCard = ({
  title,
  subtitle,
  details,
  icon,
}: {
  title: string;
  subtitle: string;
  details: string;
  icon: 'sprout' | 'basket-outline' | 'clipboard-text-outline';
}) => (
  <View style={styles.recordCard}>
    <View style={styles.recordIcon}>
      <Icon name={icon} size={22} color={colors.primary} />
    </View>
    <View style={styles.recordCopy}>
      <Text style={styles.recordTitle}>{title}</Text>
      <Text style={styles.recordSubtitle}>{subtitle}</Text>
      <Text style={styles.recordMeta}>{details}</Text>
    </View>
  </View>
);

const EmptyCard = ({title, body}: {title: string; body: string}) => (
  <View style={styles.emptyCard}>
    <Icon name="information-outline" size={24} color={colors.primary} />
    <View style={styles.recordCopy}>
      <Text style={styles.recordTitle}>{title}</Text>
      <Text style={styles.recordSubtitle}>{body}</Text>
    </View>
  </View>
);

const styles = StyleSheet.create({
  safeArea: {flex: 1, backgroundColor: colors.background},
  content: {padding: 20, paddingBottom: 32, gap: 16},
  webContent: {alignSelf: 'center', maxWidth: 1080, width: '100%'},
  header: {alignItems: 'center', flexDirection: 'row', gap: 12},
  headerIcon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 14,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  headerCopy: {flex: 1},
  title: {color: colors.onBackground, fontSize: 24, fontWeight: '700'},
  subtitle: {color: colors.secondaryText, fontSize: 13, marginTop: 4},
  refreshButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  segmentRow: {
    backgroundColor: colors.primarySoft,
    borderRadius: 13,
    flexDirection: 'row',
    padding: 4,
  },
  segment: {
    alignItems: 'center',
    borderRadius: 10,
    flex: 1,
    justifyContent: 'center',
    minHeight: 40,
  },
  segmentSelected: {backgroundColor: colors.surface, elevation: 1},
  segmentText: {color: colors.secondaryText, fontSize: 12, fontWeight: '600'},
  segmentTextSelected: {color: colors.primary},
  loading: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 14,
    flexDirection: 'row',
    gap: 10,
    padding: 18,
  },
  loadingText: {color: colors.secondaryText, fontSize: 13},
  formCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    gap: 7,
    elevation: 2,
    shadowColor: colors.shadow,
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.05,
    shadowRadius: 7,
  },
  cardTitle: {
    color: colors.onSurface,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  fieldLabel: {
    color: colors.onSurface,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 7,
    marginTop: 9,
  },
  input: {
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    color: colors.onSurface,
    fontSize: 14,
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  fieldRow: {flexDirection: 'row', gap: 10},
  flexField: {flex: 1},
  choiceRow: {gap: 7, paddingVertical: 2},
  choice: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  choiceSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  choiceText: {color: colors.secondaryText, fontSize: 11, fontWeight: '600'},
  choiceTextSelected: {color: colors.onPrimary},
  formHint: {color: colors.secondaryText, fontSize: 12, lineHeight: 18},
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 11,
    justifyContent: 'center',
    marginTop: 14,
    minHeight: 48,
  },
  primaryButtonText: {color: colors.onPrimary, fontSize: 14, fontWeight: '700'},
  disabledButton: {opacity: 0.6},
  listHeading: {
    color: colors.onBackground,
    fontSize: 17,
    fontWeight: '700',
    marginTop: 4,
  },
  recordCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    elevation: 1,
    shadowColor: colors.shadow,
    shadowOffset: {width: 0, height: 1},
    shadowOpacity: 0.04,
    shadowRadius: 5,
  },
  recordIcon: {
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  recordCopy: {flex: 1},
  recordTitle: {color: colors.onSurface, fontSize: 14, fontWeight: '700'},
  recordSubtitle: {
    color: colors.secondaryText,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 3,
  },
  recordMeta: {
    color: colors.secondaryText,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    padding: 16,
  },
  message: {color: colors.error, fontSize: 13, lineHeight: 19},
  successMessage: {color: colors.primary},
});

export default ProductionScreen;
