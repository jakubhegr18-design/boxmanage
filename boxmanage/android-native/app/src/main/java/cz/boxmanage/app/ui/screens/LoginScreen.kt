package cz.boxmanage.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import cz.boxmanage.app.data.Api
import cz.boxmanage.app.data.ApiException
import cz.boxmanage.app.data.LoginResponse
import cz.boxmanage.app.data.PasswordResetResponse
import cz.boxmanage.app.data.Store
import cz.boxmanage.app.ui.humanMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun LoginScreen(onLoggedIn: () -> Unit) {
    var username by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var error by rememberSaveable { mutableStateOf<String?>(null) }
    var loading by rememberSaveable { mutableStateOf(false) }

    var mode by rememberSaveable { mutableStateOf("login") } // login | reset
    var rkUser by rememberSaveable { mutableStateOf("") }
    var rkKey by rememberSaveable { mutableStateOf("") }
    var rkNew by rememberSaveable { mutableStateOf("") }
    var rkNew2 by rememberSaveable { mutableStateOf("") }
    var rkMsg by rememberSaveable { mutableStateOf<String?>(null) }
    var rkError by rememberSaveable { mutableStateOf<String?>(null) }
    var rkBusy by rememberSaveable { mutableStateOf(false) }

    fun submit() {
        if (username.isBlank() || password.isBlank() || loading) return
        loading = true
        error = null
        CoroutineScope(Dispatchers.Main).launch {
            try {
                val resp = withContext(Dispatchers.IO) {
                    val r = Api.post<LoginResponse>(
                        "/api/auth/login",
                        buildJsonObject {
                            put("username", username)
                            put("password", password)
                        },
                    )
                    Store.setSession(r.token, r.user.username, r.user.role, r.user.id)
                    r
                }
                loading = false
                onLoggedIn()
            } catch (e: ApiException) {
                loading = false
                error = if (e.status == 401) "Nespr?vn? u?ivatelsk? jm?no nebo heslo."
                else humanMessage(e)
            } catch (e: Exception) {
                loading = false
                error = humanMessage(e)
            }
        }
    }

    fun submitReset() {
        if (rkBusy) return
        rkError = null
        rkMsg = null
        if (rkUser.isBlank() || rkKey.isBlank() || rkNew.isBlank()) {
            rkError = "Vypl? u?ivatelsk? jm?no, obnovovac? kl?? i nov? heslo."
            return
        }
        if (rkNew != rkNew2) {
            rkError = "Nov? hesla se neshoduj?."
            return
        }
        if (rkNew.length < 4) {
            rkError = "Heslo mus? m?t alespo? 4 znaky."
            return
        }
        rkBusy = true
        CoroutineScope(Dispatchers.Main).launch {
            try {
                val r = withContext(Dispatchers.IO) {
                    Api.post<PasswordResetResponse>(
                        "/api/auth/password/reset",
                        buildJsonObject {
                            put("username", rkUser.trim())
                            put("recoveryKey", rkKey.trim())
                            put("newPassword", rkNew)
                        },
                    )
                }
                rkBusy = false
                rkMsg = r.message.ifBlank { "Heslo bylo zm?n?no. P?ihlas se a vygeneruj si nov? obnovovac? kl??." }
                rkKey = ""
                rkNew = ""
                rkNew2 = ""
                username = rkUser.trim()
                password = ""
            } catch (e: Exception) {
                rkBusy = false
                rkError = humanMessage(e)
            }
        }
    }

    Scaffold(
        topBar = { TopAppBar(title = { Text(if (mode == "login") "P?ihl??en?" else "Obnova hesla") }) },
    ) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                "P?ipojeno k ${Store.state.value.serverUrl}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.outline,
            )

            if (mode == "login") {
                OutlinedTextField(
                    value = username,
                    onValueChange = { username = it },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("U?ivatelsk? jm?no") },
                    leadingIcon = { Icon(Icons.Default.Person, null) },
                    singleLine = true,
                )
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("Heslo") },
                    leadingIcon = { Icon(Icons.Default.Lock, null) },
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    singleLine = true,
                )
                error?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
                }
                Spacer(Modifier.height(8.dp))
                Button(
                    onClick = { submit() },
                    enabled = username.isNotBlank() && password.isNotBlank() && !loading,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (loading) {
                        CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                    } else {
                        Text("P?ihl?sit se")
                    }
                }
                TextButton(onClick = {
                    mode = "reset"
                    rkUser = username
                    rkError = null
                    rkMsg = null
                    error = null
                }) {
                    Text("Zapomenut? heslo? Obnovit pomoc? kl??e")
                }
            } else {
                Text(
                    "Zadej u?ivatelsk? jm?no, obnovovac? kl?? (z vyti?t?n?ho A4 listu) a nov? heslo. Kl?? se po pou?it? deaktivuje.",
                    style = MaterialTheme.typography.bodyMedium,
                )
                OutlinedTextField(
                    value = rkUser,
                    onValueChange = { rkUser = it },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("U?ivatelsk? jm?no") },
                    leadingIcon = { Icon(Icons.Default.Person, null) },
                    singleLine = true,
                )
                OutlinedTextField(
                    value = rkKey,
                    onValueChange = { rkKey = it },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("Obnovovac? kl??") },
                    placeholder = { Text("BM-XXXXX-XXXXX-XXXXX-XXXXX") },
                    leadingIcon = { Icon(Icons.Default.Key, null) },
                    singleLine = true,
                )
                OutlinedTextField(
                    value = rkNew,
                    onValueChange = { rkNew = it },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("Nov? heslo") },
                    leadingIcon = { Icon(Icons.Default.Lock, null) },
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    singleLine = true,
                )
                OutlinedTextField(
                    value = rkNew2,
                    onValueChange = { rkNew2 = it },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("Nov? heslo znovu") },
                    leadingIcon = { Icon(Icons.Default.Lock, null) },
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    singleLine = true,
                )
                rkError?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
                }
                rkMsg?.let {
                    Text(it, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodyMedium)
                }
                Spacer(Modifier.height(8.dp))
                Button(
                    onClick = { submitReset() },
                    enabled = !rkBusy,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (rkBusy) {
                        CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                    } else {
                        Text("Obnovit heslo")
                    }
                }
                TextButton(onClick = { mode = "login"; error = null }) {
                    Text("Zp?t na p?ihl??en?")
                }
            }
        }
    }
}
