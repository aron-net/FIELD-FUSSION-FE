import React, {useCallback, useEffect, useState} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  LocalizedText as Text,
  LocalizedTextInput as TextInput,
} from 'super-app-showcase-sdk';
import {SafeAreaView} from 'react-native-safe-area-context';
import {MaterialDesignIcons as Icon} from '@react-native-vector-icons/material-design-icons/static';

import {colors} from '../theme';

const STORAGE_KEY = '@ezyfarm_local_crop_harvest_records';
const cropStages = ['Planting', 'Growing', 'Flowering', 'Ready to harvest'];
const harvestUnits = ['Kilograms (kg)', '90kg bags', 'Bunches', 'Crates'];

type CropRecord = {
  id: string;
  name: string;
  variety: string;
  farm: string;
  plantedDate: string;
  stage: string;
  area: string;
  createdAt: string;
};

type HarvestRecord = {
  id: string;
  crop: string;
  farm: string;
  quantity: string;
  unit: string;
  date: string;
  notes: string;
  createdAt: string;
};

type LocalRecords = {
  crops: CropRecord[];
  harvests: HarvestRecord[];
};

const emptyRecords: LocalRecords = {crops: [], harvests: []};

const readLocalRecords = async (): Promise<LocalRecords> => {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (!stored) {
    return emptyRecords;
  }
  const parsed: unknown = JSON.parse(stored);
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    !('crops' in parsed) ||
    !Array.isArray(parsed.crops) ||
    !('harvests' in parsed) ||
    !Array.isArray(parsed.harvests)
  ) {
    throw new Error('Saved crop and harvest records are invalid.');
  }
  return parsed as LocalRecords;
};

const FarmRecordsScreen = ({
  initialSection,
  onOpenActivities,
}: {
  initialSection?: 'crops' | 'harvests';
  onOpenActivities: () => void;
}) => {
  const [records, setRecords] = useState<LocalRecords>(emptyRecords);
  const [loaded, setLoaded] = useState(false);
  const [activeSection, setActiveSection] = useState<'crops' | 'harvests'>(
    initialSection ?? 'crops',
  );
  const [cropName, setCropName] = useState('');
  const [variety, setVariety] = useState('');
  const [cropFarm, setCropFarm] = useState('');
  const [plantedDate, setPlantedDate] = useState('');
  const [area, setArea] = useState('');
  const [stage, setStage] = useState(cropStages[0]);
  const [harvestCrop, setHarvestCrop] = useState('');
  const [harvestFarm, setHarvestFarm] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState(harvestUnits[0]);
  const [harvestDate, setHarvestDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setActiveSection(initialSection ?? 'crops');
  }, [initialSection]);

  useEffect(() => {
    let active = true;
    readLocalRecords()
      .then(savedRecords => {
        if (active) {
          setRecords(savedRecords);
        }
      })
      .catch(error => {
        console.error('FarmRecordsScreen: Unable to load local records', error);
        if (active) {
          setMessage(
            error instanceof Error
              ? error.message
              : 'Local records could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const saveRecords = useCallback(async (nextRecords: LocalRecords) => {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextRecords));
    setRecords(nextRecords);
  }, []);

  const saveCrop = async () => {
    if (!cropName.trim() || !cropFarm.trim() || !plantedDate.trim()) {
      setMessage('Enter the crop, farm name and planting date.');
      return;
    }
    if (area.trim() && (!Number.isFinite(Number(area)) || Number(area) <= 0)) {
      setMessage('Enter a valid crop area, or leave it blank.');
      return;
    }
    setSaving(true);
    setMessage('');
    const record: CropRecord = {
      id: `crop-${Date.now()}`,
      name: cropName.trim(),
      variety: variety.trim(),
      farm: cropFarm.trim(),
      plantedDate: plantedDate.trim(),
      stage,
      area: area.trim(),
      createdAt: new Date().toISOString(),
    };
    try {
      await saveRecords({
        crops: [record, ...records.crops],
        harvests: records.harvests,
      });
      setCropName('');
      setVariety('');
      setCropFarm('');
      setPlantedDate('');
      setArea('');
      setStage(cropStages[0]);
      setMessage('Crop saved on this device.');
    } catch (error) {
      console.error('FarmRecordsScreen: Unable to save crop record', error);
      setMessage(
        error instanceof Error ? error.message : 'Crop could not be saved.',
      );
    } finally {
      setSaving(false);
    }
  };

  const saveHarvest = async () => {
    if (
      !harvestCrop.trim() ||
      !harvestFarm.trim() ||
      !harvestDate.trim() ||
      !quantity.trim() ||
      !Number.isFinite(Number(quantity)) ||
      Number(quantity) <= 0
    ) {
      setMessage('Enter the crop, farm, harvest date and a valid quantity.');
      return;
    }
    setSaving(true);
    setMessage('');
    const record: HarvestRecord = {
      id: `harvest-${Date.now()}`,
      crop: harvestCrop.trim(),
      farm: harvestFarm.trim(),
      quantity: quantity.trim(),
      unit,
      date: harvestDate.trim(),
      notes: notes.trim(),
      createdAt: new Date().toISOString(),
    };
    try {
      await saveRecords({
        crops: records.crops,
        harvests: [record, ...records.harvests],
      });
      setHarvestCrop('');
      setHarvestFarm('');
      setQuantity('');
      setHarvestDate('');
      setNotes('');
      setUnit(harvestUnits[0]);
      setMessage('Harvest saved on this device.');
    } catch (error) {
      console.error('FarmRecordsScreen: Unable to save harvest record', error);
      setMessage(
        error instanceof Error ? error.message : 'Harvest could not be saved.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <Icon name="sprout" size={25} color={colors.primary} />
          </View>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>Farm records</Text>
            <Text style={styles.subtitle}>
              Crops and harvests are saved on this device.
            </Text>
          </View>
        </View>

        <View style={styles.notice}>
          <Icon name="cloud-off-outline" size={19} color={colors.primary} />
          <Text style={styles.noticeText}>
            These records are stored locally. They are not yet synchronized to
            the farm backend.
          </Text>
        </View>

        <View style={styles.summaryRow}>
          <SummaryCard
            label="Crop batches"
            value={loaded ? String(records.crops.length) : '—'}
            icon="sprout"
          />
          <SummaryCard
            label="Harvests"
            value={loaded ? String(records.harvests.length) : '—'}
            icon="basket-outline"
          />
        </View>

        <View style={styles.segmentRow}>
          <SegmentButton
            label="Crops"
            selected={activeSection === 'crops'}
            onPress={() => {
              setActiveSection('crops');
              setMessage('');
            }}
          />
          <SegmentButton
            label="Harvests"
            selected={activeSection === 'harvests'}
            onPress={() => {
              setActiveSection('harvests');
              setMessage('');
            }}
          />
        </View>

        {!loaded ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>Loading saved records…</Text>
          </View>
        ) : activeSection === 'crops' ? (
          <>
            <View style={styles.formCard}>
              <Text style={styles.cardTitle}>Register a crop batch</Text>
              <Field
                label="Crop"
                value={cropName}
                onChangeText={setCropName}
                placeholder="e.g. Robusta coffee"
              />
              <Field
                label="Variety (optional)"
                value={variety}
                onChangeText={setVariety}
                placeholder="e.g. Kituza"
              />
              <Field
                label="Farm name"
                value={cropFarm}
                onChangeText={setCropFarm}
                placeholder="e.g. Kagogo Hill"
              />
              <View style={styles.fieldRow}>
                <View style={styles.flexField}>
                  <Field
                    label="Planting date"
                    value={plantedDate}
                    onChangeText={setPlantedDate}
                    placeholder="YYYY-MM-DD"
                  />
                </View>
                <View style={styles.flexField}>
                  <Field
                    label="Area (acres)"
                    value={area}
                    onChangeText={setArea}
                    placeholder="Optional"
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>
              <Text style={styles.fieldLabel}>Growth stage</Text>
              <ChoiceRow
                choices={cropStages}
                value={stage}
                onChange={setStage}
              />
              <PrimaryButton
                label="Save crop batch"
                saving={saving}
                onPress={saveCrop}
              />
            </View>

            <Text style={styles.listHeading}>Saved crop batches</Text>
            {records.crops.length === 0 ? (
              <EmptyCard
                icon="sprout"
                title="No crop batches yet"
                body="Add the first batch above to keep track of planting and growth."
              />
            ) : (
              records.crops.map(record => (
                <View key={record.id} style={styles.recordCard}>
                  <RecordIcon icon="sprout" />
                  <View style={styles.recordCopy}>
                    <Text style={styles.recordTitle}>{record.name}</Text>
                    <Text style={styles.recordSubtitle}>
                      {record.farm}
                      {record.variety ? ` · ${record.variety}` : ''}
                    </Text>
                    <Text style={styles.recordMeta}>
                      Planted {record.plantedDate} · {record.stage}
                      {record.area ? ` · ${record.area} acres` : ''}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </>
        ) : (
          <>
            <View style={styles.formCard}>
              <Text style={styles.cardTitle}>Record a harvest</Text>
              <Field
                label="Crop"
                value={harvestCrop}
                onChangeText={setHarvestCrop}
                placeholder="e.g. Yellow maize"
              />
              <Field
                label="Farm name"
                value={harvestFarm}
                onChangeText={setHarvestFarm}
                placeholder="e.g. Kagogo Hill"
              />
              <View style={styles.fieldRow}>
                <View style={styles.flexField}>
                  <Field
                    label="Harvest date"
                    value={harvestDate}
                    onChangeText={setHarvestDate}
                    placeholder="YYYY-MM-DD"
                  />
                </View>
                <View style={styles.flexField}>
                  <Field
                    label="Quantity"
                    value={quantity}
                    onChangeText={setQuantity}
                    placeholder="e.g. 180"
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>
              <Text style={styles.fieldLabel}>Unit</Text>
              <ChoiceRow
                choices={harvestUnits}
                value={unit}
                onChange={setUnit}
              />
              <Field
                label="Notes (optional)"
                value={notes}
                onChangeText={setNotes}
                placeholder="Grade, storage location or other notes"
              />
              <PrimaryButton
                label="Save harvest"
                saving={saving}
                onPress={saveHarvest}
              />
            </View>

            <Text style={styles.listHeading}>Saved harvests</Text>
            {records.harvests.length === 0 ? (
              <EmptyCard
                icon="basket-outline"
                title="No harvests yet"
                body="Record a harvest above to track its quantity and date."
              />
            ) : (
              records.harvests.map(record => (
                <View key={record.id} style={styles.recordCard}>
                  <RecordIcon icon="basket-outline" />
                  <View style={styles.recordCopy}>
                    <Text style={styles.recordTitle}>{record.crop}</Text>
                    <Text style={styles.recordSubtitle}>
                      {record.farm} · {record.date}
                    </Text>
                    <Text style={styles.recordMeta}>
                      {record.quantity} {record.unit}
                      {record.notes ? ` · ${record.notes}` : ''}
                    </Text>
                  </View>
                </View>
              ))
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

        <Pressable
          accessibilityRole="button"
          onPress={onOpenActivities}
          style={styles.activityLink}>
          <Icon
            name="clipboard-text-outline"
            size={22}
            color={colors.primary}
          />
          <View style={styles.activityLinkCopy}>
            <Text style={styles.activityLinkTitle}>Farm activity log</Text>
            <Text style={styles.activityLinkSubtitle}>
              Record and sync activities when online
            </Text>
          </View>
          <Icon name="chevron-right" size={22} color={colors.secondaryText} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const Field = ({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'decimal-pad';
}) => (
  <>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.secondaryText}
      keyboardType={keyboardType}
      style={styles.input}
      maxLength={120}
    />
  </>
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
            style={[styles.choiceText, selected && styles.choiceTextSelected]}>
            {choice}
          </Text>
        </Pressable>
      );
    })}
  </ScrollView>
);

const SummaryCard = ({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: 'sprout' | 'basket-outline';
}) => (
  <View style={styles.summaryCard}>
    <Icon name={icon} size={20} color={colors.primary} />
    <Text style={styles.summaryValue}>{value}</Text>
    <Text style={styles.summaryLabel}>{label}</Text>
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

const RecordIcon = ({icon}: {icon: 'sprout' | 'basket-outline'}) => (
  <View style={styles.recordIcon}>
    <Icon name={icon} size={22} color={colors.primary} />
  </View>
);

const EmptyCard = ({
  icon,
  title,
  body,
}: {
  icon: 'sprout' | 'basket-outline';
  title: string;
  body: string;
}) => (
  <View style={styles.emptyCard}>
    <Icon name={icon} size={26} color={colors.primary} />
    <View style={styles.emptyCopy}>
      <Text style={styles.recordTitle}>{title}</Text>
      <Text style={styles.recordSubtitle}>{body}</Text>
    </View>
  </View>
);

const styles = StyleSheet.create({
  safeArea: {flex: 1, backgroundColor: colors.background},
  content: {padding: 18, paddingBottom: 32, gap: 14},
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
  notice: {
    alignItems: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: 12,
    flexDirection: 'row',
    gap: 9,
    padding: 12,
  },
  noticeText: {
    color: colors.onBackground,
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
  summaryRow: {flexDirection: 'row', gap: 10},
  summaryCard: {
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    padding: 13,
  },
  summaryValue: {
    color: colors.onSurface,
    fontSize: 22,
    fontWeight: '700',
    marginTop: 9,
  },
  summaryLabel: {color: colors.secondaryText, fontSize: 11, marginTop: 2},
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
  segmentSelected: {
    backgroundColor: colors.surface,
    elevation: 1,
  },
  segmentText: {color: colors.secondaryText, fontSize: 13, fontWeight: '600'},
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
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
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
    marginTop: 13,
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
  choiceRow: {gap: 7},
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
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 11,
    justifyContent: 'center',
    marginTop: 18,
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
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    padding: 13,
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
  emptyCopy: {flex: 1},
  message: {color: colors.error, fontSize: 13, lineHeight: 19},
  successMessage: {color: colors.primary},
  activityLink: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
    padding: 14,
  },
  activityLinkCopy: {flex: 1},
  activityLinkTitle: {color: colors.onSurface, fontSize: 14, fontWeight: '700'},
  activityLinkSubtitle: {
    color: colors.secondaryText,
    fontSize: 11,
    marginTop: 4,
  },
});

export default FarmRecordsScreen;
