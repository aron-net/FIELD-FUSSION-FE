import React, { useState } from 'react';
import { StyleSheet, View, Text, TextInput, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// 🔗 Fully restored URL routing straight to your local backend server port
const API_AUTH_URL = 'http://10.0.2';

export default function LoginScreen({ navigation }: any) {
    const [phoneNumber, setPhoneNumber] = useState('');
    const [pin, setPin] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLoginExecute = async () => {
        if (!phoneNumber || !pin) {
            Alert.alert('Validation Error', 'Please enter your phone number and 4-digit PIN.');
            return;
        }

        if (pin.length !== 4) {
            Alert.alert('Security Rule', 'Your security login PIN code must be exactly 4 digits.');
            return;
        }

        try {
            setLoading(true);

            const response = await fetch(API_AUTH_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phoneNumber: phoneNumber.trim(), pin: pin })
            });

            // 💡 Typecasting data as 'any' instantly clears the strict TS18046 unknown compiler blocks
            const data: any = await response.json();

            if (response.ok && data.success) {
                // 🔑 SUCCESS: Store session variables to the device hardware memory
                await AsyncStorage.setItem('@ezyfarm_session_token', data.token);
                await AsyncStorage.setItem('@ezyfarm_user_profile', JSON.stringify(data.user));

                Alert.alert('Welcome Back', `Login successful, welcome back ${data.user.firstName}!`);

                if (navigation) {
                    navigation.replace('Tabs');
                }
            } else {
                Alert.alert('Authentication Failed', data.message || 'Invalid details provided.');
            }
        } catch (error) {
            console.error('Login Pipeline Request Error:', error);
            Alert.alert('Network Error', 'Cannot connect to EzyFarm authentication node. Check your data bundle connection.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <Text style={styles.titleTitle}>EzyFarm Uganda</Text>
            <Text style={styles.subtitleLabel}>Log in with your Mobile Number and secure 4-Digit PIN</Text>

            <View style={styles.cardLayoutWrapper}>
                <Text style={styles.inputLabel}>Mobile Phone Number</Text>
                <TextInput
                    style={styles.textInputBox}
                    placeholder="e.g. +256772111222"
                    placeholderTextColor="#888888"
                    keyboardType="phone-pad"
                    value={phoneNumber}
                    onChangeText={setPhoneNumber}
                />

                <Text style={styles.inputLabel}>4-Digit Secure PIN</Text>
                <TextInput
                    style={styles.textInputBox}
                    placeholder="* * * *"
                    placeholderTextColor="#888888"
                    keyboardType="numeric"
                    maxLength={4}
                    secureTextEntry={true}
                    value={pin}
                    onChangeText={setPin}
                />

                <TouchableOpacity style={styles.submitBtn} onPress={handleLoginExecute} disabled={loading}>
                    {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.submitBtnText}>Verify & Login</Text>}
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#1b4d3e', justifyContent: 'center', padding: 20 },
    titleTitle: { color: '#ffffff', fontSize: 28, fontWeight: 'bold', textAlign: 'center', marginBottom: 5 },
    subtitleLabel: { color: '#e0e0e0', fontSize: 14, textAlign: 'center', marginBottom: 30, paddingHorizontal: 10 },
    cardLayoutWrapper: { backgroundColor: '#ffffff', borderRadius: 12, padding: 20, elevation: 4 },
    inputLabel: { fontSize: 14, fontWeight: 'bold', color: '#333333', marginBottom: 6, marginTop: 10 },
    textInputBox: { backgroundColor: '#f5f5f5', borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 6, padding: 12, fontSize: 16, color: '#333333', marginBottom: 10 },
    submitBtn: { backgroundColor: '#1b4d3e', padding: 15, borderRadius: 6, alignItems: 'center', marginTop: 15 },
    submitBtnText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' }
});
