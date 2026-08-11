import { StyleSheet, View } from "react-native";

import { Button, Card, Mono, Screen, SegmentedControl, TabHeader, Text } from "../../components";
import { useAuth } from "../../context/AuthContext";
import { SCENARIO_OPTIONS, useScenario } from "../../context/ScenarioContext";
import { BASE_URL } from "../../services/api";
import { colors, spacing } from "../../theme";

/**
 * Sahne kontrolu (uygulama logosuna uzun basarak acilir).
 * Jurili demoda hata ekranlarini sirayla gostermek icin; akisi degistirmez,
 * sadece bir sonraki cagrinin sonucunu belirler.
 */
export function ScenarioScreen({ navigation }) {
  const { scenario, update, reset } = useScenario();
  const { expireSessionNow, signOut } = useAuth();

  return (
    <Screen header={<TabHeader title="Sahne kontrolü" action={<Button title="Kapat" variant="secondary" size="sm" onPress={() => navigation.goBack()} />} />}>
      <Card padding={spacing.lg}>
        <Mono variant="label">BACKEND</Mono>
        <Mono variant="value" color={colors.inkMuted}>
          {BASE_URL}
        </Mono>
        <Text variant="caption">
          Demo modunda istekler taklit katmanına gider; live modda yukarıdaki adrese.
        </Text>
      </Card>

      {SCENARIO_OPTIONS.map((group) => (
        <Card key={group.key} padding={spacing.lg}>
          <View style={styles.groupHead}>
            <Text variant="strong">{group.title}</Text>
            <Text variant="caption">{group.hint}</Text>
          </View>
          <SegmentedControl
            options={group.options}
            value={scenario[group.key]}
            onChange={(value) => update(group.key, value)}
          />
        </Card>
      ))}

      <Card padding={spacing.lg}>
        <Mono variant="label">OTURUM</Mono>
        <Button
          title="Oturumu şimdi sonlandır (06.1)"
          variant="secondary"
          size="sm"
          onPress={() => {
            expireSessionNow();
            navigation.goBack();
          }}
        />
        <Button title="Çıkış yap" variant="danger" size="sm" onPress={signOut} />
        <Button title="Senaryoyu sıfırla" variant="quiet" size="sm" onPress={reset} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  groupHead: { gap: 2 },
});
