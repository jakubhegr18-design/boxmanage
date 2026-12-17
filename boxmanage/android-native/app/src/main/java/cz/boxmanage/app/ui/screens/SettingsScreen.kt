package cz.boxmanage.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.QrCode
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import cz.boxmanage.app.data.Api
import cz.boxmanage.app.data.PasswordChangeResponse
import cz.boxmanage.app.data.RecoveryKeyGenerated
import cz.boxmanage.app.data.RecoveryKeyStatus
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
fun SettingsScreen(onOpenRemote: () -> Unit) {
    val state by Store.state.collectAsState()
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    val clipboard = LocalClipboardManager.current

    var serverDialog by remember { mutableStateOf(false) }
    var passwordDialog by remember { mutableStateOf(false) }
    var recoveryDialog by remember { mutableStateOf(false) }
    var recoveryDeactivateDialog by remember { mutableStateOf(false) }

    var rkStatus by remember { mutableStateOf<RecoveryKeyStatus?>(null) }
    var generatedKey by remember { mutableStateOf<RecoveryKeyGenerated?>(null) }

    suspend fun loadRecoveryStatus() {
        try {
            val s = withContext(Dispatchers.IO) { Api.get<RecoveryKeyStatus>("/api/auth/recovery-key") }
            rkStatus = s
        } catch (_: Exception) {
            // ignore - older server or no connection
        }
    }

    LaunchedEffect(Unit) { loadRecoveryStatus() }

    Scaffold(
        topBar = { TopAppBar(title = { Text("V?ce") }) },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { padding ->
        Column(
            Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Card(Modifier.fillMaxWidth().padding(16.dp)) {
                ListItem(
                    headlineContent = { Text(state.username.ifEmpty { "?" }, fontWeight = FontWeight.Bold) },
                    supportingContent = {
                        Text("Role: ${state.role.ifEmpty { "?" }}")
                    },
                    leadingContent = {
                        Icon(Icons.Default.Person, null, tint = MaterialTheme.colorScheme.primary)
                    },
                )
            }

            Card(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
                Column {
                    ListItem(
                        headlineContent = { Text("D?lkov? skener") },
                        supportingContent = { Text("Vytvo?it QR k?d a sledovat naskenovan? krabice.") },
                        leadingContent = {
                            Icon(Icons.Filled.QrCode, null, tint = MaterialTheme.colorScheme.primary)
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    TextButton(onClick = onOpenRemote, modifier = Modifier.align(Alignment.End).padding(end = 8.dp)) {
                        Text("Otev??t")
                    }
                }
            }

            Card(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
                Column {
                    ListItem(
                        headlineContent = { Text("Adresa serveru") },
                        supportingContent = { Text(state.serverUrl) },
                        leadingContent = {
                            Icon(Icons.Default.Link, null, tint = MaterialTheme.colorScheme.primary)
                        },
                    )
                    TextButton(onClick = { serverDialog = true }, modifier = Modifier.align(Alignment.End).padding(end = 8.dp)) {
                        Text("Zm?nit")
                    }
                }
            }

            Card(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
                Column {
                    ListItem(
                        headlineContent = { Text("Zm?nit heslo") },
                        supportingContent = { Text("Po zm?n? hesla se ostatn? p?ihl??en? odhl?s?.") },
                        leadingContent = {
                            Icon(Icons.Default.Lock, null, tint = MaterialTheme.colorScheme.primary)
                        },
                    )
                    TextButton(onClick = { passwordDialog = true }, modifier = Modifier.align(Alignment.End).padding(end = 8.dp)) {
                        Text("Zm?nit")
                    }
                }
            }

            Card(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
                Column {
                    ListItem(
                        headlineContent = { Text("Obnovovac? kl??") },
                        supportingContent = {
                            val s = rkStatus
                            val statusText = when {
                                s == null -> "Na??t?m stav?"
                                s.active -> "Aktivn?" + (s.createdAt?.let { " (vytvo?en $it)" } ?: "")
                                else -> "Nenastaven"
                            }
                            Text("Jednor?zov? kl?? pro obnovu zapomenut?ho hesla. $statusText")
                        },
                        leadingContent = {
                            Icon(Icons.Default.Key, null, tint = MaterialTheme.colorScheme.primary)
                        },
                    )

                    generatedKey?.let { gk ->
                        Column(Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) {
                            Text("Nov? obnovovac? kl?? (ulo? si ho te?):", style = MaterialTheme.typography.labelLarge)
                            Spacer(Modifier.height(6.dp))
                            Text(
                                gk.key,
                                style = MaterialTheme.typography.titleMedium,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold,
                            )
                            Spacer(Modifier.height(6.dp))
                            Text(
                                "Kl?? se po pou?it? deaktivuje. Po p?ihl??en? si vygeneruj nov?. Na webu si ho m??e? i vytisknout na A4.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.outline,
                            )
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                                TextButton(onClick = {
                                    clipboard.setText(AnnotatedString(gk.key))
                                    scope.launch { snackbar.showSnackbar("Kl?? zkop?rov?n do schr?nky.") }
                                }) { Text("Kop?rovat") }
                                TextButton(onClick = { generatedKey = null }) { Text("Skr?t") }
                            }
                        }
                    }

                    Row(
                        Modifier.fillMaxWidth().padding(end = 8.dp, bottom = 4.dp),
                        horizontalArrangement = Arrangement.End,
                    ) {
                        if (rkStatus?.active == true) {
                            TextButton(onClick = { recoveryDeactivateDialog = true }) { Text("Deaktivovat") }
                        }
                        TextButton(onClick = { recoveryDialog = true }) {
                            Text(if (rkStatus?.active == true) "Vygenerovat nov?" else "Vygenerovat")
                        }
                    }
                }
            }

            Card(Modifier.fillMaxWidth().padding(16.dp)) {
                Column {
                    ListItem(
                        headlineContent = { Text("Odhl?sit se") },
                        leadingContent = {
                            Icon(Icons.Default.Logout, null, tint = MaterialTheme.colorScheme.error)
                        },
                    )
                    TextButton(onClick = {
                        CoroutineScope(Dispatchers.IO).launch { Store.clearSession() }
                    }, modifier = Modifier.align(Alignment.End).padding(end = 8.dp)) {
                        Text("Odhl?sit", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
        }
    }

    if (serverDialog) {
        ServerEditDialog(
            initial = state.serverUrl,
            onDismiss = { serverDialog = false },
            onSave = { url ->
                CoroutineScope(Dispatchers.IO).launch {
                    Store.setServerUrl(url)
                    scope.launch { snackbar.showSnackbar("Adresa serveru ulo?ena.") }
                }
                serverDialog = false
            },
        )
    }
    if (passwordDialog) {
        PasswordDialog(
            onDismiss = { passwordDialog = false },
            onSave = { current, new ->
                CoroutineScope(Dispatchers.Main).launch {
                    try {
                        val r = withContext(Dispatchers.IO) {
                            Api.patch<PasswordChangeResponse>(
                                "/api/auth/password",
                                buildJsonObject {
                                    put("currentPassword", current)
                                    put("newPassword", new)
                                },
                            )
                        }
                        if (!r.token.isNullOrBlank()) {
                            withContext(Dispatchers.IO) { Store.updateToken(r.token) }
                        }
                        passwordDialog = false
                        scope.launch { snackbar.showSnackbar("Heslo zm?n?no. Ostatn? p?ihl??en? byla odhl??ena.") }
                    } catch (e: Exception) {
                        scope.launch { snackbar.showSnackbar(humanMessage(e)) }
                    }
                }
            },
        )
    }
    if (recoveryDialog) {
        RecoveryGenerateDialog(
            onDismiss = { recoveryDialog = false },
            onGenerate = { currentPassword ->
                CoroutineScope(Dispatchers.Main).launch {
                    try {
                        val r = withContext(Dispatchers.IO) {
                            Api.post<RecoveryKeyGenerated>(
                                "/api/auth/recovery-key",
                                buildJsonObject { put("currentPassword", currentPassword) },
                            )
                        }
                        generatedKey = r
                        rkStatus = RecoveryKeyStatus(active = true, createdAt = r.createdAt)
                        recoveryDialog = false
                        scope.launch { snackbar.showSnackbar("Obnovovac? kl?? byl vygenerov?n. Ulo? si ho.") }
                    } catch (e: Exception) {
                        scope.launch { snackbar.showSnackbar(humanMessage(e)) }
                    }
                }
            },
        )
    }
    if (recoveryDeactivateDialog) {
        RecoveryDeactivateDialog(
            onDismiss = { recoveryDeactivateDialog = false },
            onConfirm = { currentPassword ->
                CoroutineScope(Dispatchers.Main).launch {
                    try {
                        withContext(Dispatchers.IO) {
                            Api.delete<RecoveryKeyStatus>(
                                "/api/auth/recovery-key",
                                buildJsonObject { put("currentPassword", currentPassword) },
                            )
                        }
                        generatedKey = null
                        rkStatus = RecoveryKeyStatus(active = false, createdAt = null)
                        recoveryDeactivateDialog = false
                        scope.launch { snackbar.showSnackbar("Obnovovac? kl?? byl deaktivov?n.") }
                    } catch (e: Exception) {
                        scope.launch { snackbar.showSnackbar(humanMessage(e)) }
                    }
                }
            },
        )
    }
}

@Composable
private fun ServerEditDialog(
    initial: String,
    onDismiss: () -> Unit,
    onSave: (String) -> Unit,
) {
    var url by rememberSaveable { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Adresa serveru") },
        text = {
            OutlinedTextField(
                value = url,
                onValueChange = { url = it },
                label = { Text("http://host:8090 (LAN) nebo https://...") },
                singleLine = true,
            )
        },
        confirmButton = {
            TextButton(onClick = { onSave(url) }, enabled = url.isNotBlank()) { Text("Ulo?it") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zru?it") } },
    )
}

@Composable
private fun PasswordDialog(
    onDismiss: () -> Unit,
    onSave: (current: String, new: String) -> Unit,
) {
    var current by rememberSaveable { mutableStateOf("") }
    var newPw by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Zm?nit heslo") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = current,
                    onValueChange = { current = it },
                    label = { Text("Sou?asn? heslo") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                )
                OutlinedTextField(
                    value = newPw,
                    onValueChange = { newPw = it },
                    label = { Text("Nov? heslo") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                )
            }
        },
        confirmButton = {
            TextButton(
                onClick = { onSave(current, newPw) },
                enabled = current.isNotBlank() && newPw.isNotBlank(),
            ) { Text("Ulo?it") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zru?it") } },
    )
}

@Composable
private fun RecoveryGenerateDialog(
    onDismiss: () -> Unit,
    onGenerate: (currentPassword: String) -> Unit,
) {
    var current by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Vygenerovat obnovovac? kl??") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Kl?? se zobraz? jen jednou. Ulo? si ho nebo ho vytiskni z webu (A4).")
                OutlinedTextField(
                    value = current,
                    onValueChange = { current = it },
                    label = { Text("Sou?asn? heslo (pro potvrzen?)") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onGenerate(current) }, enabled = current.isNotBlank()) { Text("Vygenerovat") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zru?it") } },
    )
}

@Composable
private fun RecoveryDeactivateDialog(
    onDismiss: () -> Unit,
    onConfirm: (currentPassword: String) -> Unit,
) {
    var current by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Deaktivovat obnovovac? kl??") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Po deaktivaci nebude mo?n? obnovit heslo t?mto kl??em.")
                OutlinedTextField(
                    value = current,
                    onValueChange = { current = it },
                    label = { Text("Sou?asn? heslo (pro potvrzen?)") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onConfirm(current) }, enabled = current.isNotBlank()) { Text("Deaktivovat") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zru?it") } },
    )
}
