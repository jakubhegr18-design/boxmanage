package cz.boxmanage.app.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Flare
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cz.boxmanage.app.data.Api
import cz.boxmanage.app.data.Drawer
import cz.boxmanage.app.data.Location
import cz.boxmanage.app.data.OkResponse
import cz.boxmanage.app.ui.EmptyBox
import cz.boxmanage.app.ui.ErrorBox
import cz.boxmanage.app.ui.LoadingBox
import cz.boxmanage.app.ui.UiState
import cz.boxmanage.app.ui.humanMessage
import cz.boxmanage.app.ui.loadUiState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private val LOCATION_TYPES = listOf(
    "" to "Běžná lokace (stará)",
    "místnost" to "Místnost",
    "skříň" to "Skříň",
    "úložné místo" to "Úložné místo",
)

private fun typeLabel(type: String): String =
    LOCATION_TYPES.firstOrNull { it.first == type }?.second ?: if (type.isBlank()) "" else type

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun LocationsScreen() {
    var reload by remember { mutableIntStateOf(0) }
    val result = loadUiState("locs_$reload") { Api.get<List<Location>>("/api/locations") }
    val allLocations = (result.state as? UiState.Data)?.value ?: emptyList()

    var addDialog by remember { mutableStateOf(false) }
    var editLocation by remember { mutableStateOf<Location?>(null) }
    var deleteLocation by remember { mutableStateOf<Location?>(null) }
    var expandedLoc by remember { mutableStateOf<Long?>(null) }
    var drawers by remember { mutableStateOf<List<Drawer>>(emptyList()) }
    var drawerAddFor by remember { mutableStateOf<Long?>(null) }
    var editingDrawer by remember { mutableStateOf<Drawer?>(null) }
    var drawerToDelete by remember { mutableStateOf<Drawer?>(null) }
    val snackbar = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()

    LaunchedEffect(expandedLoc, reload) {
        val id = expandedLoc
        if (id == null) {
            drawers = emptyList()
        } else {
            drawers = try {
                withContext(Dispatchers.IO) { Api.get<List<Drawer>>("/api/locations/$id/drawers") }
            } catch (_: Exception) {
                emptyList()
            }
        }
    }

    fun reloadDrawers() {
        val id = expandedLoc ?: return
        CoroutineScope(Dispatchers.Main).launch {
            drawers = try {
                withContext(Dispatchers.IO) { Api.get<List<Drawer>>("/api/locations/$id/drawers") }
            } catch (_: Exception) {
                emptyList()
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Lokace") },
                actions = {
                    IconButton(onClick = { addDialog = true }) {
                        Icon(Icons.Default.Add, "Přidat lokaci")
                    }
                },
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { padding ->
        when (val s = result.state) {
            is UiState.Loading -> LoadingBox()
            is UiState.Error -> ErrorBox(s.message, result.retry)
            is UiState.Data -> {
                Column(
                    Modifier.fillMaxSize().padding(padding).padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        "Hierarchie: místnost → skříň / úložné místo → šuplík",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.outline,
                    )
                    if (s.value.isEmpty()) {
                        EmptyBox("Žádné lokace. Přidejte první přes ikonu +.")
                    } else {
                        LazyColumn(
                            Modifier.fillMaxSize(),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            items(s.value, key = { it.id }) { loc ->
                                Card(
                                    Modifier
                                        .fillMaxWidth()
                                        .padding(start = (loc.level.coerceAtMost(4) * 12).dp),
                                ) {
                                    ListItem(
                                        headlineContent = { Text(loc.name) },
                                        supportingContent = {
                                            Column {
                                                val parts = mutableListOf<String>()
                                                if (typeLabel(loc.type).isNotBlank()) parts.add(typeLabel(loc.type))
                                                if (!loc.parentName.isNullOrBlank()) parts.add("v ${loc.parentName}")
                                                parts.add("${loc.boxCount} krabic")
                                                if (loc.lightEntity.isNotBlank()) parts.add("světlo: ${loc.lightEntity}")
                                                Text(parts.joinToString(" • "))
                                                if (loc.description.isNotBlank()) Text(loc.description)
                                            }
                                        },
                                        leadingContent = {
                                            Icon(
                                                Icons.Default.Inventory2,
                                                null,
                                                tint = MaterialTheme.colorScheme.primary,
                                            )
                                        },
                                        trailingContent = {
                                            Row(verticalAlignment = Alignment.CenterVertically) {
                                                if (loc.lightEntity.isNotBlank()) {
                                                    IconButton(onClick = {
                                                        CoroutineScope(Dispatchers.IO).launch {
                                                            try {
                                                                Api.post<OkResponse>("/api/locations/${loc.id}/find")
                                                                scope.launch { snackbar.showSnackbar("Světlo \"${loc.lightEntity}\" bliká.") }
                                                            } catch (e: Exception) {
                                                                scope.launch { snackbar.showSnackbar(humanMessage(e)) }
                                                            }
                                                        }
                                                    }) {
                                                        Icon(Icons.Default.Flare, "Najít", Modifier.size(20.dp), tint = MaterialTheme.colorScheme.primary)
                                                    }
                                                }
                                                IconButton(onClick = { expandedLoc = if (expandedLoc == loc.id) null else loc.id }) {
                                                    Icon(Icons.Default.Add, "Šuplíky (${loc.drawerCount})", Modifier.size(20.dp))
                                                }
                                                IconButton(onClick = { editLocation = loc }) {
                                                    Icon(Icons.Default.Edit, "Upravit", Modifier.size(20.dp))
                                                }
                                                IconButton(onClick = { deleteLocation = loc }) {
                                                    Icon(Icons.Default.Delete, "Smazat", Modifier.size(20.dp), tint = MaterialTheme.colorScheme.error)
                                                }
                                            }
                                        },
                                    )

                                    if (expandedLoc == loc.id) {
                                        Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) {
                                            Text("Šuplíky", style = MaterialTheme.typography.labelLarge)
                                            if (drawers.isEmpty()) {
                                                Text("Žádné šuplíky.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.outline)
                                            } else {
                                                drawers.forEach { d ->
                                                    Row(
                                                        Modifier.fillMaxWidth().clickable { editingDrawer = d },
                                                        verticalAlignment = Alignment.CenterVertically,
                                                    ) {
                                                        Text("• ${d.name} (${d.boxCount} krabic)", modifier = Modifier.weight(1f))
                                                        IconButton(onClick = { drawerToDelete = d }) {
                                                            Icon(Icons.Default.Delete, "Smazat šuplík", Modifier.size(18.dp), tint = MaterialTheme.colorScheme.error)
                                                        }
                                                    }
                                                }
                                            }
                                            TextButton(onClick = { drawerAddFor = loc.id }) {
                                                Text("+ Přidat šuplík")
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (addDialog) {
        LocationEditDialog(
            title = "Nová lokace",
            parents = allLocations,
            onDismiss = { addDialog = false },
            onSave = { name, desc, light, type, parentId ->
                CoroutineScope(Dispatchers.Main).launch {
                    try {
                        withContext(Dispatchers.IO) {
                            Api.post<OkResponse>(
                                "/api/locations",
                                buildJsonObject {
                                    put("name", name)
                                    put("description", desc)
                                    put("lightEntity", light)
                                    put("type", type)
                                    put("parentId", parentId)
                                },
                            )
                        }
                        scope.launch { snackbar.showSnackbar("Lokace vytvořena.") }
                        reload++
                    } catch (e: Exception) {
                        scope.launch { snackbar.showSnackbar(humanMessage(e)) }
                    }
                }
                addDialog = false
            },
        )
    }
    editLocation?.let { loc ->
        LocationEditDialog(
            title = "Upravit lokaci",
            initialName = loc.name,
            initialDesc = loc.description,
            initialLight = loc.lightEntity,
            initialType = loc.type,
            initialParentId = loc.parentId,
            parents = allLocations.filter { it.id != loc.id },
            onDismiss = { editLocation = null },
            onSave = { name, desc, light, type, parentId ->
                CoroutineScope(Dispatchers.Main).launch {
                    try {
                        withContext(Dispatchers.IO) {
                            Api.patch<OkResponse>(
                                "/api/locations/${loc.id}",
                                buildJsonObject {
                                    put("name", name)
                                    put("description", desc)
                                    put("lightEntity", light)
                                    put("type", type)
                                    put("parentId", parentId)
                                },
                            )
                        }
                        scope.launch { snackbar.showSnackbar("Lokace uložena.") }
                        reload++
                    } catch (e: Exception) {
                        scope.launch { snackbar.showSnackbar(humanMessage(e)) }
                    }
                }
                editLocation = null
            },
        )
    }
    deleteLocation?.let { loc ->
        AlertDialog(
            onDismissRequest = { deleteLocation = null },
            title = { Text("Smazat lokaci?") },
            text = { Text("Lokace \"${loc.name}\" bude smazána. Krabice zůstanou bez lokace, podřazené lokace se přesunou nahoru.") },
            confirmButton = {
                TextButton(onClick = {
                    CoroutineScope(Dispatchers.Main).launch {
                        try {
                            withContext(Dispatchers.IO) { Api.delete<OkResponse>("/api/locations/${loc.id}") }
                            reload++
                        } catch (e: Exception) {
                            snackbar.showSnackbar(humanMessage(e))
                        }
                    }
                    deleteLocation = null
                }) { Text("Smazat") }
            },
            dismissButton = { TextButton(onClick = { deleteLocation = null }) { Text("Zrušit") } },
        )
    }
    drawerAddFor?.let { locId ->
        DrawerEditDialog(
            title = "Nový šuplík",
            onDismiss = { drawerAddFor = null },
            onSave = { name ->
                CoroutineScope(Dispatchers.Main).launch {
                    try {
                        withContext(Dispatchers.IO) {
                            Api.post<OkResponse>("/api/locations/$locId/drawers", buildJsonObject { put("name", name) })
                        }
                        scope.launch { snackbar.showSnackbar("Šuplík přidán.") }
                        reloadDrawers()
                        reload++
                    } catch (e: Exception) {
                        scope.launch { snackbar.showSnackbar(humanMessage(e)) }
                    }
                }
                drawerAddFor = null
            },
        )
    }
    editingDrawer?.let { d ->
        val locId = expandedLoc
        DrawerEditDialog(
            title = "Upravit šuplík",
            initialName = d.name,
            onDismiss = { editingDrawer = null },
            onSave = { name ->
                if (locId != null) {
                    CoroutineScope(Dispatchers.Main).launch {
                        try {
                            withContext(Dispatchers.IO) {
                                Api.patch<OkResponse>("/api/locations/$locId/drawers/${d.id}", buildJsonObject { put("name", name) })
                            }
                            scope.launch { snackbar.showSnackbar("Šuplík uložen.") }
                            reloadDrawers()
                        } catch (e: Exception) {
                            scope.launch { snackbar.showSnackbar(humanMessage(e)) }
                        }
                    }
                }
                editingDrawer = null
            },
        )
    }
    drawerToDelete?.let { d ->
        val locId = expandedLoc
        AlertDialog(
            onDismissRequest = { drawerToDelete = null },
            title = { Text("Smazat šuplík?") },
            text = { Text("Šuplík \"${d.name}\" bude smazán. Krabice v něm zůstanou bez šuplíku.") },
            confirmButton = {
                TextButton(onClick = {
                    if (locId != null) {
                        CoroutineScope(Dispatchers.Main).launch {
                            try {
                                withContext(Dispatchers.IO) { Api.delete<OkResponse>("/api/locations/$locId/drawers/${d.id}") }
                                scope.launch { snackbar.showSnackbar("Šuplík smazán.") }
                                reloadDrawers()
                            } catch (e: Exception) {
                                scope.launch { snackbar.showSnackbar(humanMessage(e)) }
                            }
                        }
                    }
                    drawerToDelete = null
                }) { Text("Smazat") }
            },
            dismissButton = { TextButton(onClick = { drawerToDelete = null }) { Text("Zrušit") } },
        )
    }
}

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
private fun LocationEditDialog(
    title: String,
    initialName: String = "",
    initialDesc: String = "",
    initialLight: String = "",
    initialType: String = "místnost",
    initialParentId: Long? = null,
    parents: List<Location> = emptyList(),
    onDismiss: () -> Unit,
    onSave: (name: String, desc: String, light: String, type: String, parentId: Long?) -> Unit,
) {
    var name by rememberSaveable { mutableStateOf(initialName) }
    var desc by rememberSaveable { mutableStateOf(initialDesc) }
    var light by rememberSaveable { mutableStateOf(initialLight) }
    var type by rememberSaveable { mutableStateOf(initialType) }
    var parentId by rememberSaveable { mutableStateOf(initialParentId) }
    var typeExpanded by remember { mutableStateOf(false) }
    var parentExpanded by remember { mutableStateOf(false) }
    val parentChoices = parents.filter { it.type.isBlank() || it.type == "místnost" }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Název") }, singleLine = true)
                Box {
                    ButtonLikeMenu(label = "Typ: ${typeLabel(type)}", expanded = typeExpanded, onToggle = { typeExpanded = it }) {
                        LOCATION_TYPES.forEach { (value, label) ->
                            DropdownMenuItem(text = { Text(label) }, onClick = { type = value; typeExpanded = false })
                        }
                    }
                }
                if (type != "místnost") {
                    Box {
                        ButtonLikeMenu(
                            label = "Leží v: ${parentChoices.firstOrNull { it.id == parentId }?.name ?: "—"}",
                            expanded = parentExpanded,
                            onToggle = { parentExpanded = it },
                        ) {
                            DropdownMenuItem(text = { Text("— bez nadřazené lokace —") }, onClick = { parentId = null; parentExpanded = false })
                            parentChoices.forEach { p ->
                                DropdownMenuItem(text = { Text(p.name) }, onClick = { parentId = p.id; parentExpanded = false })
                            }
                        }
                    }
                }
                OutlinedTextField(value = desc, onValueChange = { desc = it }, label = { Text("Popis") })
                OutlinedTextField(
                    value = light,
                    onValueChange = { light = it },
                    label = { Text("Světlo (entity, např. light.kitchen)") },
                    singleLine = true,
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onSave(name.trim(), desc.trim(), light.trim(), type, parentId) }, enabled = name.isNotBlank()) {
                Text("Uložit")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušit") } },
    )
}

@Composable
private fun ButtonLikeMenu(
    label: String,
    expanded: Boolean,
    onToggle: (Boolean) -> Unit,
    content: @Composable androidx.compose.foundation.layout.ColumnScope.() -> Unit,
) {
    androidx.compose.material3.Button(onClick = { onToggle(!expanded) }, modifier = Modifier.fillMaxWidth()) {
        Text(label)
    }
    DropdownMenu(expanded = expanded, onDismissRequest = { onToggle(false) }, content = content)
}

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
private fun DrawerEditDialog(
    title: String,
    initialName: String = "",
    onDismiss: () -> Unit,
    onSave: (name: String) -> Unit,
) {
    var name by rememberSaveable { mutableStateOf(initialName) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Název šuplíku") }, singleLine = true)
        },
        confirmButton = {
            TextButton(onClick = { onSave(name.trim()) }, enabled = name.isNotBlank()) { Text("Uložit") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Zrušit") } },
    )
}
